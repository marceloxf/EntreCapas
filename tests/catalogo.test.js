const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');

const app = require('../src/app');
const config = require('../src/config/env');
const { lerId, lerPaginacao, formatarPaginacao } = require('../src/utils/paginacao');

function tokenComPerfil(perfil) {
  return jwt.sign(
    { id: 1, nome: 'Teste', email: 'teste@entrecapas.pt', perfil },
    config.jwt.secret
  );
}

describe('utils/paginacao', () => {
  it('valida IDs positivos e rejeita valores inválidos com 400', () => {
    assert.equal(lerId('5'), 5);
    assert.throws(() => lerId('abc'), (err) => err.status === 400);
    assert.throws(() => lerId(0), (err) => err.status === 400);
    assert.throws(() => lerId(-3), (err) => err.status === 400);
  });

  it('calcula paginação padrão e limita limit a 50', () => {
    assert.deepEqual(lerPaginacao({}), { page: 1, limit: 12, offset: 0 });
    assert.deepEqual(lerPaginacao({ page: '3', limit: '999' }), {
      page: 3,
      limit: 50,
      offset: 100,
    });
    assert.deepEqual(formatarPaginacao(25, 1, 10), {
      pagina: 1,
      limite: 10,
      total: 25,
      total_paginas: 3,
    });
  });
});

describe('HTTP validação e permissões do catálogo', () => {
  it('bloqueia escrita sem token (401), leitor (403) e valida payload/filtros inválidos (400)', async () => {
    const server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    const { port } = server.address();
    const base = `http://127.0.0.1:${port}`;
    const headerLeitor = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${tokenComPerfil('leitor')}`,
    };
    const headerAdmin = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${tokenComPerfil('administrador')}`,
    };

    try {
      // Sem token -> 401
      for (const rota of ['/api/autores', '/api/generos', '/api/livros']) {
        const res = await fetch(`${base}${rota}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        });
        assert.equal(res.status, 401, `Esperava 401 em POST ${rota}`);
      }

      // Leitor -> 403
      for (const rota of ['/api/autores', '/api/generos', '/api/livros']) {
        const res = await fetch(`${base}${rota}`, {
          method: 'POST',
          headers: headerLeitor,
          body: JSON.stringify({}),
        });
        assert.equal(res.status, 403, `Esperava 403 em POST ${rota}`);
      }

      // Admin com dados inválidos -> 400
      const resAutor = await fetch(`${base}/api/autores`, {
        method: 'POST',
        headers: headerAdmin,
        body: JSON.stringify({ nome: 'A' }),
      });
      assert.equal(resAutor.status, 400);

      const resGenero = await fetch(`${base}/api/generos`, {
        method: 'POST',
        headers: headerAdmin,
        body: JSON.stringify({ nome: '' }),
      });
      assert.equal(resGenero.status, 400);

      const resLivro = await fetch(`${base}/api/livros`, {
        method: 'POST',
        headers: headerAdmin,
        body: JSON.stringify({ titulo: 'Sem ISBN válido', isbn: '123' }),
      });
      assert.equal(resLivro.status, 400);

      // Filtros inválidos -> 400
      const resOrdem = await fetch(`${base}/api/livros?ordenar=invalido`);
      assert.equal(resOrdem.status, 400);

      const resNota = await fetch(`${base}/api/livros?classificacao_min=9`);
      assert.equal(resNota.status, 400);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
