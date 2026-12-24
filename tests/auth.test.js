const { describe, it, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const app = require('../src/app');
const config = require('../src/config/env');
const { pool } = require('../src/config/db');
const { autenticar, apenasAdmin } = require('../src/middlewares/auth');
const authService = require('../src/services/authService');

const queryOriginal = pool.query.bind(pool);
const getConnectionOriginal = pool.getConnection.bind(pool);

afterEach(() => {
  pool.query = queryOriginal;
  pool.getConnection = getConnectionOriginal;
});

function criarRespostaMock() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

describe('middlewares/auth', () => {
  it('autenticar devolve 401 sem token', () => {
    const req = { headers: {} };
    const res = criarRespostaMock();
    let chamouNext = false;

    autenticar(req, res, () => {
      chamouNext = true;
    });

    assert.equal(chamouNext, false);
    assert.equal(res.statusCode, 401);
  });

  it('autenticar devolve 401 com token inválido', () => {
    const req = { headers: { authorization: 'Bearer token_invalido' } };
    const res = criarRespostaMock();
    let chamouNext = false;

    autenticar(req, res, () => {
      chamouNext = true;
    });

    assert.equal(chamouNext, false);
    assert.equal(res.statusCode, 401);
  });

  it('autenticar aceita token válido e preenche req.utilizador', () => {
    const token = jwt.sign(
      { id: 7, nome: 'Ana', email: 'ana@teste.pt', perfil: 'leitor' },
      config.jwt.secret
    );
    const req = { headers: { authorization: `Bearer ${token}` } };
    const res = criarRespostaMock();
    let chamouNext = false;

    autenticar(req, res, () => {
      chamouNext = true;
    });

    assert.equal(chamouNext, true);
    assert.deepEqual(req.utilizador, {
      id: 7,
      nome: 'Ana',
      email: 'ana@teste.pt',
      perfil: 'leitor',
    });
  });

  it('apenasAdmin bloqueia leitores com 403 e deixa passar administradores', () => {
    const resLeitor = criarRespostaMock();
    let nextLeitor = false;
    apenasAdmin({ utilizador: { perfil: 'leitor' } }, resLeitor, () => {
      nextLeitor = true;
    });
    assert.equal(nextLeitor, false);
    assert.equal(resLeitor.statusCode, 403);

    const resAdmin = criarRespostaMock();
    let nextAdmin = false;
    apenasAdmin({ utilizador: { perfil: 'administrador' } }, resAdmin, () => {
      nextAdmin = true;
    });
    assert.equal(nextAdmin, true);
  });
});

describe('authService', () => {
  it('registar rejeita dados inválidos com 400', async () => {
    await assert.rejects(
      () => authService.registar({ nome: 'A', email: 'invalido', password: '123' }),
      (err) => err.status === 400
    );
  });

  it('registar rejeita email duplicado com 409', async () => {
    pool.query = async () => [[{ id_utilizador: 1 }]];

    await assert.rejects(
      () =>
        authService.registar({
          nome: 'Ana Silva',
          email: 'ana@teste.pt',
          password: 'Password123',
        }),
      (err) => err.status === 409
    );
  });

  it('registar cria utilizador leitor, gera hash bcrypt, cria 3 estantes padrão e devolve JWT', async () => {
    const queries = [];
    let commitFeito = false;
    let libertouConn = false;

    pool.query = async () => [[]];
    pool.getConnection = async () => ({
      beginTransaction: async () => {},
      query: async (sql, params) => {
        queries.push({ sql, params });
        if (sql.includes('INSERT INTO utilizadores')) {
          return [{ insertId: 42 }];
        }
        return [{}];
      },
      commit: async () => {
        commitFeito = true;
      },
      rollback: async () => {},
      release: () => {
        libertouConn = true;
      },
    });

    const resultado = await authService.registar({
      nome: '  Ana Silva  ',
      email: '  ANA@TESTE.PT ',
      password: 'Password123',
      perfil: 'administrador', // deve ser ignorado
    });

    assert.equal(commitFeito, true);
    assert.equal(libertouConn, true);
    assert.equal(resultado.utilizador.id_utilizador, 42);
    assert.equal(resultado.utilizador.nome, 'Ana Silva');
    assert.equal(resultado.utilizador.email, 'ana@teste.pt');
    assert.equal(resultado.utilizador.perfil, 'leitor');
    assert.equal(resultado.utilizador.password_hash, undefined);

    const payload = jwt.verify(resultado.token, config.jwt.secret);
    assert.equal(payload.id, 42);
    assert.equal(payload.perfil, 'leitor');

    const insertUser = queries[0];
    assert.equal(insertUser.params[3], 'leitor');
    assert.equal(await bcrypt.compare('Password123', insertUser.params[2]), true);

    const insertsEstantes = queries.slice(1);
    assert.equal(insertsEstantes.length, 3);
    assert.deepEqual(
      insertsEstantes.map((q) => q.params[2]),
      ['quero_ler', 'a_ler', 'lido']
    );
  });

  it('login rejeita falta de campos com 400', async () => {
    await assert.rejects(
      () => authService.login({ email: '', password: '' }),
      (err) => err.status === 400
    );
  });

  it('login rejeita conta só OAuth ou password errada com 401', async () => {
    pool.query = async () => [[{ id_utilizador: 1, email: 'g@teste.pt', password_hash: null }]];
    await assert.rejects(
      () => authService.login({ email: 'g@teste.pt', password: 'Password123' }),
      (err) => err.status === 401
    );

    const hash = await bcrypt.hash('Certa123', 10);
    pool.query = async () => [
      [{ id_utilizador: 2, nome: 'Joao', email: 'j@teste.pt', password_hash: hash, perfil: 'leitor' }],
    ];
    await assert.rejects(
      () => authService.login({ email: 'j@teste.pt', password: 'Errada123' }),
      (err) => err.status === 401
    );
  });

  it('login válido devolve token JWT e utilizador sem password_hash', async () => {
    const hash = await bcrypt.hash('Certa123', 10);
    pool.query = async () => [
      [{ id_utilizador: 2, nome: 'Joao', email: 'j@teste.pt', password_hash: hash, perfil: 'leitor' }],
    ];

    const resultado = await authService.login({
      email: 'J@TESTE.PT',
      password: 'Certa123',
    });

    assert.equal(resultado.utilizador.id_utilizador, 2);
    assert.equal(resultado.utilizador.password_hash, undefined);
    const payload = jwt.verify(resultado.token, config.jwt.secret);
    assert.equal(payload.id, 2);
  });
});

describe('HTTP /api/auth', () => {
  it('responde corretamente a /me sem token, registo inválido, JSON malformado e /health', async () => {
    const server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    const { port } = server.address();
    const baseUrl = `http://127.0.0.1:${port}`;

    try {
      const resHealth = await fetch(`${baseUrl}/api/health`);
      assert.equal(resHealth.status, 200);

      const resMe = await fetch(`${baseUrl}/api/auth/me`);
      assert.equal(resMe.status, 401);

      const resRegisto = await fetch(`${baseUrl}/api/auth/registo`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nome: 'A', email: 'x', password: '123' }),
      });
      assert.equal(resRegisto.status, 400);

      const resJsonInvalido = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{malformado',
      });
      assert.equal(resJsonInvalido.status, 400);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
