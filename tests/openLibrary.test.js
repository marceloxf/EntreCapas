const { describe, it, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');

const app = require('../src/app');
const config = require('../src/config/env');
const { pool } = require('../src/config/db');
const openLibraryService = require('../src/services/openLibraryService');
const livroService = require('../src/services/livroService');

const queryOriginal = pool.query.bind(pool);
const getConnectionOriginal = pool.getConnection.bind(pool);
const fetchOriginal = global.fetch;
const obterPorIdOriginal = livroService.obterPorId;

afterEach(() => {
  pool.query = queryOriginal;
  pool.getConnection = getConnectionOriginal;
  global.fetch = fetchOriginal;
  livroService.obterPorId = obterPorIdOriginal;
});

describe('openLibraryService', () => {
  it('normalizarIsbn aceita ISBN-10/13 com hífenes e rejeita inválidos com 400', () => {
    assert.equal(openLibraryService.normalizarIsbn('978-0-451-52493-5'), '9780451524935');
    assert.equal(openLibraryService.normalizarIsbn('0-451-52493-x'), '045152493X');
    assert.throws(() => openLibraryService.normalizarIsbn('123'), (err) => err.status === 400);
  });

  it('pesquisarExterno rejeita termo curto (400) e cruza resultados com a BD local', async () => {
    await assert.rejects(
      () => openLibraryService.pesquisarExterno({ q: 'a' }),
      (err) => err.status === 400
    );

    global.fetch = async () =>
      new Response(
        JSON.stringify({
          numFound: 2,
          docs: [
            {
              title: '1984',
              author_name: ['George Orwell'],
              first_publish_year: 1949,
              isbn: ['0451524934', '9780451524935'],
              number_of_pages_median: 328,
              subject: ['Dystopia', 'Classics'],
            },
            {
              title: 'Brave New World',
              author_name: ['Aldous Huxley'],
              first_publish_year: 1932,
              isbn: ['9780060850524'],
              cover_i: 12345,
            },
          ],
        }),
        { status: 200 }
      );

    pool.query = async () => [[{ id_livro: 2, isbn: '9780451524935' }]];

    const res = await openLibraryService.pesquisarExterno({ q: 'dystopia', limit: 2 });
    assert.equal(res.total, 2);
    assert.equal(res.dados[0].isbn, '9780451524935');
    assert.equal(res.dados[0].ja_existe_local, true);
    assert.equal(res.dados[0].id_livro_local, 2);
    assert.equal(res.dados[1].ja_existe_local, false);
    assert.equal(res.dados[1].id_livro_local, null);
  });

  it('importarPorIsbn devolve 409 se ISBN já existir e 404 se não existir na Open Library', async () => {
    pool.query = async () => [[{ id_livro: 2 }]];
    await assert.rejects(
      () => openLibraryService.importarPorIsbn('9780451524935'),
      (err) => err.status === 409
    );

    pool.query = async () => [[]];
    global.fetch = async () => new Response('Not Found', { status: 404 });
    await assert.rejects(
      () => openLibraryService.importarPorIsbn('9780000000000'),
      (err) => err.status === 404
    );
  });

  it('importarPorIsbn cria livro, autor e género numa transação', async () => {
    const queries = [];
    let commitFeito = false;

    pool.query = async () => [[]];
    pool.getConnection = async () => ({
      beginTransaction: async () => {},
      query: async (sql, params) => {
        queries.push({ sql, params });
        if (sql.includes('INSERT INTO livros')) return [{ insertId: 10 }];
        if (sql.startsWith('SELECT id_autor')) return [[]];
        if (sql.includes('INSERT INTO autores')) return [{ insertId: 20 }];
        if (sql.startsWith('SELECT id_genero')) return [[]];
        if (sql.includes('INSERT INTO generos')) return [{ insertId: 30 }];
        return [{}];
      },
      commit: async () => {
        commitFeito = true;
      },
      rollback: async () => {},
      release: () => {},
    });

    global.fetch = async (url) => {
      const u = String(url);
      if (u.endsWith('/isbn/9780060850524.json')) {
        return new Response(
          JSON.stringify({
            title: 'Brave New World',
            publish_date: 'October 18, 2006',
            number_of_pages: 288,
            works: [{ key: '/works/OL1W' }],
            authors: [{ key: '/authors/OL1A' }],
          }),
          { status: 200 }
        );
      }
      if (u.endsWith('/works/OL1W.json')) {
        return new Response(
          JSON.stringify({
            description: { value: 'A classic dystopian novel.' },
            subjects: ['Science Fiction', 'Dystopia'],
          }),
          { status: 200 }
        );
      }
      if (u.endsWith('/authors/OL1A.json')) {
        return new Response(JSON.stringify({ name: 'Aldous Huxley' }), { status: 200 });
      }
      return new Response('Not found', { status: 404 });
    };

    livroService.obterPorId = async (id) => ({ id_livro: id, titulo: 'Brave New World' });

    const criado = await openLibraryService.importarPorIsbn('978-0-06-085052-4');
    assert.equal(commitFeito, true);
    assert.equal(criado.id_livro, 10);
    assert.equal(queries[0].params[1], '9780060850524');
    assert.equal(queries[0].params[2], 2006);
    assert.equal(queries[0].params[3], 'A classic dystopian novel.');
    assert.equal(queries[0].params[4], 288);
    assert.ok(queries.some((q) => q.sql.includes('INSERT INTO autores') && q.params[0] === 'Aldous Huxley'));
    assert.ok(queries.some((q) => q.sql.includes('INSERT INTO generos') && q.params[0] === 'Science Fiction'));
  });
});

describe('HTTP /api/livros externo e importação', () => {
  it('não colide com /:id e protege importação com 401/403', async () => {
    const server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    const { port } = server.address();
    const base = `http://127.0.0.1:${port}`;
    const tokenLeitor = jwt.sign(
      { id: 2, nome: 'Leitor', email: 'leitor@teste.pt', perfil: 'leitor' },
      config.jwt.secret
    );

    try {
      const resPesq = await fetch(`${base}/api/livros/externo/pesquisa?q=a`);
      assert.equal(resPesq.status, 400);

      const res401 = await fetch(`${base}/api/livros/importar-isbn`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isbn: '9780060850524' }),
      });
      assert.equal(res401.status, 401);

      const res403 = await fetch(`${base}/api/livros/importar-isbn`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokenLeitor}`,
        },
        body: JSON.stringify({ isbn: '9780060850524' }),
      });
      assert.equal(res403.status, 403);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
