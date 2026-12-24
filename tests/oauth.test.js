const { describe, it, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');

const app = require('../src/app');
const config = require('../src/config/env');
const { pool } = require('../src/config/db');
const oauthService = require('../src/services/oauthService');

const queryOriginal = pool.query.bind(pool);
const getConnectionOriginal = pool.getConnection.bind(pool);
const fetchOriginal = global.fetch;
const googleOriginal = { ...config.google };

afterEach(() => {
  pool.query = queryOriginal;
  pool.getConnection = getConnectionOriginal;
  global.fetch = fetchOriginal;
  Object.assign(config.google, googleOriginal);
});

describe('oauthService', () => {
  it('obterUrlGoogle devolve 503 sem configuração e URL válida quando configurado', () => {
    config.google.clientId = '';
    config.google.clientSecret = '';
    assert.throws(
      () => oauthService.obterUrlGoogle('abc123'),
      (err) => err.status === 503
    );

    config.google.clientId = 'test-client-id';
    config.google.clientSecret = 'test-client-secret';
    const url = new URL(oauthService.obterUrlGoogle('abc123'));
    assert.equal(url.origin, 'https://accounts.google.com');
    assert.equal(url.searchParams.get('client_id'), 'test-client-id');
    assert.equal(url.searchParams.get('redirect_uri'), config.google.redirectUri);
    assert.equal(url.searchParams.get('scope'), 'openid email profile');
    assert.equal(url.searchParams.get('state'), 'abc123');
  });

  it('cria novo utilizador Google com password_hash NULL e 3 estantes padrão', async () => {
    const queries = [];
    let commitFeito = false;

    pool.query = async () => [[]];
    pool.getConnection = async () => ({
      beginTransaction: async () => {},
      query: async (sql, params) => {
        queries.push({ sql, params });
        if (sql.includes('INSERT INTO utilizadores')) return [{ insertId: 77 }];
        return [{}];
      },
      commit: async () => {
        commitFeito = true;
      },
      rollback: async () => {},
      release: () => {},
    });

    const resultado = await oauthService.encontrarOuCriarUtilizadorGoogle({
      oauthId: 'google-sub-1',
      email: 'maria@gmail.com',
      nome: 'Maria Sousa',
    });

    assert.equal(commitFeito, true);
    assert.equal(resultado.utilizador.id_utilizador, 77);
    assert.equal(resultado.utilizador.perfil, 'leitor');
    assert.match(queries[0].sql, /NULL, 'google'/);
    assert.equal(queries.slice(1).length, 3);
    assert.equal(jwt.verify(resultado.token, config.jwt.secret).id, 77);
  });

  it('liga oauth_id a uma conta local existente com o mesmo email', async () => {
    const updates = [];
    pool.query = async (sql, params) => {
      if (sql.startsWith('SELECT')) {
        return [[{
          id_utilizador: 5,
          nome: 'Pedro',
          email: 'pedro@teste.pt',
          perfil: 'leitor',
          oauth_provider: null,
          oauth_id: null,
        }]];
      }
      updates.push({ sql, params });
      return [{}];
    };

    const resultado = await oauthService.encontrarOuCriarUtilizadorGoogle({
      oauthId: 'google-sub-5',
      email: 'pedro@teste.pt',
      nome: 'Pedro',
    });

    assert.equal(updates.length, 1);
    assert.deepEqual(updates[0].params, ['google', 'google-sub-5', 5]);
    assert.equal(resultado.utilizador.id_utilizador, 5);
  });

  it('utilizador Google recorrente entra sem INSERT nem UPDATE', async () => {
    let chamadas = 0;
    pool.query = async () => {
      chamadas += 1;
      return [[{
        id_utilizador: 9,
        nome: 'Rita',
        email: 'rita@gmail.com',
        perfil: 'leitor',
        oauth_provider: 'google',
        oauth_id: 'google-sub-9',
      }]];
    };

    const resultado = await oauthService.encontrarOuCriarUtilizadorGoogle({
      oauthId: 'google-sub-9',
      email: 'rita@gmail.com',
      nome: 'Rita',
    });

    assert.equal(chamadas, 1);
    assert.equal(jwt.verify(resultado.token, config.jwt.secret).id, 9);
  });
});

describe('HTTP /api/auth/google', () => {
  it('valida 503 sem config, redirect com cookie state, erro 400 em CSRF e callback válido', async () => {
    const server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    const { port } = server.address();
    const baseUrl = `http://127.0.0.1:${port}`;

    try {
      // 1. Sem credenciais -> 503
      config.google.clientId = '';
      config.google.clientSecret = '';
      const res503 = await fetch(`${baseUrl}/api/auth/google`, { redirect: 'manual' });
      assert.equal(res503.status, 503);

      // 2. Com credenciais -> 302 para Google + cookie HttpOnly oauth_state
      config.google.clientId = 'cid';
      config.google.clientSecret = 'csecret';
      const resInit = await fetch(`${baseUrl}/api/auth/google`, { redirect: 'manual' });
      assert.equal(resInit.status, 302);
      const location = resInit.headers.get('location');
      assert.ok(location.startsWith('https://accounts.google.com/o/oauth2/v2/auth?'));
      const setCookie = resInit.headers.get('set-cookie');
      assert.match(setCookie, /HttpOnly/);
      const stateMatch = setCookie.match(/oauth_state=([^;]+)/);
      assert.ok(stateMatch);
      const state = stateMatch[1];

      // 3. Callback com state errado -> 400
      const resBadState = await fetch(
        `${baseUrl}/api/auth/google/callback?code=xyz&state=errado`,
        {
          redirect: 'manual',
          headers: { Cookie: `oauth_state=${state}` },
        }
      );
      assert.equal(resBadState.status, 400);

      // 4. Callback válido -> 302 para login.html#token=<jwt> e limpa cookie
      global.fetch = async (url, opts) => {
        const u = String(url);
        if (u.startsWith('https://oauth2.googleapis.com/token')) {
          return new Response(JSON.stringify({ access_token: 'mock_token' }), { status: 200 });
        }
        if (u.startsWith('https://www.googleapis.com/oauth2/v3/userinfo')) {
          return new Response(
            JSON.stringify({
              sub: 'sub-99',
              email: 'novo@gmail.com',
              name: 'Novo Google',
              email_verified: true,
            }),
            { status: 200 }
          );
        }
        return fetchOriginal(url, opts);
      };

      pool.query = async () => [[{
        id_utilizador: 99,
        nome: 'Novo Google',
        email: 'novo@gmail.com',
        perfil: 'leitor',
        oauth_provider: 'google',
        oauth_id: 'sub-99',
      }]];

      const resOk = await fetch(
        `${baseUrl}/api/auth/google/callback?code=valid_code&state=${state}`,
        {
          redirect: 'manual',
          headers: { Cookie: `oauth_state=${state}` },
        }
      );
      assert.equal(resOk.status, 302);
      const redirectUrl = resOk.headers.get('location');
      assert.ok(redirectUrl.startsWith(`${config.appUrl}/login.html#token=`));
      assert.match(resOk.headers.get('set-cookie'), /Max-Age=0/);
      const jwtToken = decodeURIComponent(redirectUrl.split('#token=')[1]);
      assert.equal(jwt.verify(jwtToken, config.jwt.secret).id, 99);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
