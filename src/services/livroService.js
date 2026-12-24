const { pool } = require('../config/db');
const { criarErro } = require('../middlewares/erros');
const { lerId, lerPaginacao, formatarPaginacao } = require('../utils/paginacao');

// Mapa fixo para impedir SQL injection no parâmetro "ordenar".
const ORDENACOES = {
  titulo_asc: 'l.titulo ASC',
  titulo_desc: 'l.titulo DESC',
  ano_desc: 'l.ano_publicacao DESC, l.titulo ASC',
  ano_asc: 'l.ano_publicacao ASC, l.titulo ASC',
  classificacao_desc: 'classificacao_media DESC, total_criticas DESC, l.titulo ASC',
  recentes: 'l.id_livro DESC',
};

function normalizarListaIds(lista, nome) {
  if (lista === undefined) return undefined;
  if (!Array.isArray(lista)) {
    throw criarErro(400, `${nome} deve ser uma lista de IDs.`);
  }
  return [...new Set(lista.map((item) => lerId(item, nome)))];
}

function validarDadosLivro(body = {}) {
  const titulo = typeof body.titulo === 'string' ? body.titulo.trim() : '';
  if (!titulo) {
    throw criarErro(400, 'O título do livro é obrigatório.');
  }

  const isbnLimpo = typeof body.isbn === 'string' ? body.isbn.replace(/[\s-]/g, '') : '';
  if (isbnLimpo.length < 10 || isbnLimpo.length > 20) {
    throw criarErro(400, 'O ISBN deve ter entre 10 e 20 caracteres.');
  }

  let anoPublicacao = null;
  if (body.ano_publicacao !== undefined && body.ano_publicacao !== null && body.ano_publicacao !== '') {
    anoPublicacao = Number(body.ano_publicacao);
    if (!Number.isInteger(anoPublicacao) || anoPublicacao < 1000 || anoPublicacao > 2100) {
      throw criarErro(400, 'Ano de publicação inválido.');
    }
  }

  let numPaginas = null;
  if (body.num_paginas !== undefined && body.num_paginas !== null && body.num_paginas !== '') {
    numPaginas = Number(body.num_paginas);
    if (!Number.isInteger(numPaginas) || numPaginas < 1) {
      throw criarErro(400, 'O número de páginas deve ser um inteiro positivo.');
    }
  }

  const sinopse = typeof body.sinopse === 'string' && body.sinopse.trim() ? body.sinopse.trim() : null;

  let capaUrl = null;
  if (typeof body.capa_url === 'string' && body.capa_url.trim()) {
    capaUrl = body.capa_url.trim();
    if (!/^https?:\/\//.test(capaUrl) && !capaUrl.startsWith('/')) {
      throw criarErro(400, 'URL da capa inválida.');
    }
  }

  return {
    titulo,
    isbn: isbnLimpo,
    ano_publicacao: anoPublicacao,
    sinopse,
    num_paginas: numPaginas,
    capa_url: capaUrl,
    autores: normalizarListaIds(body.autores, 'Autores'),
    generos: normalizarListaIds(body.generos, 'Géneros'),
  };
}

// Busca autores e géneros de vários livros em apenas 2 queries (evita N+1).
async function anexarAutoresEGeneros(livros) {
  if (livros.length === 0) return livros;
  const ids = livros.map((l) => l.id_livro);

  const [autoresRows] = await pool.query(
    `SELECT la.id_livro, a.id_autor, a.nome
     FROM livro_autor la
     INNER JOIN autores a ON a.id_autor = la.id_autor
     WHERE la.id_livro IN (?)
     ORDER BY a.nome ASC`,
    [ids]
  );
  const [generosRows] = await pool.query(
    `SELECT lg.id_livro, g.id_genero, g.nome
     FROM livro_genero lg
     INNER JOIN generos g ON g.id_genero = lg.id_genero
     WHERE lg.id_livro IN (?)
     ORDER BY g.nome ASC`,
    [ids]
  );

  const autoresPorLivro = new Map();
  for (const row of autoresRows) {
    if (!autoresPorLivro.has(row.id_livro)) autoresPorLivro.set(row.id_livro, []);
    autoresPorLivro.get(row.id_livro).push({ id_autor: row.id_autor, nome: row.nome });
  }

  const generosPorLivro = new Map();
  for (const row of generosRows) {
    if (!generosPorLivro.has(row.id_livro)) generosPorLivro.set(row.id_livro, []);
    generosPorLivro.get(row.id_livro).push({ id_genero: row.id_genero, nome: row.nome });
  }

  return livros.map((livro) => ({
    ...livro,
    classificacao_media: Number(livro.classificacao_media),
    total_criticas: Number(livro.total_criticas),
    autores: autoresPorLivro.get(livro.id_livro) || [],
    generos: generosPorLivro.get(livro.id_livro) || [],
  }));
}

async function listar(query = {}) {
  const { page, limit, offset } = lerPaginacao(query);
  const criterio = query.ordenar || 'titulo_asc';
  const orderBy = ORDENACOES[criterio];
  if (!orderBy) {
    throw criarErro(400, 'Critério de ordenação inválido.');
  }

  const condicoes = [];
  const paramsWhere = [];

  if (typeof query.q === 'string' && query.q.trim()) {
    const termo = `%${query.q.trim()}%`;
    condicoes.push('(l.titulo LIKE ? OR l.isbn LIKE ?)');
    paramsWhere.push(termo, termo);
  }
  if (query.genero !== undefined && query.genero !== '') {
    condicoes.push(
      'EXISTS (SELECT 1 FROM livro_genero lg WHERE lg.id_livro = l.id_livro AND lg.id_genero = ?)'
    );
    paramsWhere.push(lerId(query.genero, 'Género'));
  }
  if (query.autor !== undefined && query.autor !== '') {
    condicoes.push(
      'EXISTS (SELECT 1 FROM livro_autor la WHERE la.id_livro = l.id_livro AND la.id_autor = ?)'
    );
    paramsWhere.push(lerId(query.autor, 'Autor'));
  }

  const whereSql = condicoes.length > 0 ? `WHERE ${condicoes.join(' AND ')}` : '';

  let havingSql = '';
  const paramsHaving = [];
  if (query.classificacao_min !== undefined && query.classificacao_min !== '') {
    const notaMin = Number(query.classificacao_min);
    if (!Number.isFinite(notaMin) || notaMin < 1 || notaMin > 5) {
      throw criarErro(400, 'A classificação mínima deve estar entre 1 e 5.');
    }
    havingSql = 'HAVING COALESCE(AVG(c.classificacao), 0) >= ?';
    paramsHaving.push(notaMin);
  }

  const [[{ total }]] = await pool.query(
    `SELECT COUNT(*) AS total FROM (
       SELECT l.id_livro
       FROM livros l
       LEFT JOIN criticas c ON c.id_livro = l.id_livro
       ${whereSql}
       GROUP BY l.id_livro
       ${havingSql}
     ) AS sub`,
    [...paramsWhere, ...paramsHaving]
  );

  const [linhas] = await pool.query(
    `SELECT
       l.id_livro, l.titulo, l.isbn, l.ano_publicacao, l.sinopse, l.num_paginas, l.capa_url,
       ROUND(COALESCE(AVG(c.classificacao), 0), 1) AS classificacao_media,
       COUNT(c.id_critica) AS total_criticas
     FROM livros l
     LEFT JOIN criticas c ON c.id_livro = l.id_livro
     ${whereSql}
     GROUP BY l.id_livro
     ${havingSql}
     ORDER BY ${orderBy}
     LIMIT ? OFFSET ?`,
    [...paramsWhere, ...paramsHaving, limit, offset]
  );

  return {
    dados: await anexarAutoresEGeneros(linhas),
    paginacao: formatarPaginacao(total, page, limit),
  };
}

async function obterPorId(idRaw) {
  const id = lerId(idRaw, 'ID do livro');
  const [linhas] = await pool.query(
    `SELECT
       l.id_livro, l.titulo, l.isbn, l.ano_publicacao, l.sinopse, l.num_paginas, l.capa_url,
       ROUND(COALESCE(AVG(c.classificacao), 0), 1) AS classificacao_media,
       COUNT(c.id_critica) AS total_criticas
     FROM livros l
     LEFT JOIN criticas c ON c.id_livro = l.id_livro
     WHERE l.id_livro = ?
     GROUP BY l.id_livro`,
    [id]
  );
  if (linhas.length === 0) {
    throw criarErro(404, 'Livro não encontrado.');
  }

  const [autores] = await pool.query(
    `SELECT a.id_autor, a.nome, a.biografia
     FROM livro_autor la
     INNER JOIN autores a ON a.id_autor = la.id_autor
     WHERE la.id_livro = ?
     ORDER BY a.nome ASC`,
    [id]
  );
  const [generos] = await pool.query(
    `SELECT g.id_genero, g.nome
     FROM livro_genero lg
     INNER JOIN generos g ON g.id_genero = lg.id_genero
     WHERE lg.id_livro = ?
     ORDER BY g.nome ASC`,
    [id]
  );

  return {
    ...linhas[0],
    classificacao_media: Number(linhas[0].classificacao_media),
    total_criticas: Number(linhas[0].total_criticas),
    autores,
    generos,
  };
}

async function guardarRelacoes(conn, idLivro, autores, generos) {
  if (autores !== undefined) {
    await conn.query('DELETE FROM livro_autor WHERE id_livro = ?', [idLivro]);
    for (const idAutor of autores) {
      await conn.query('INSERT INTO livro_autor (id_livro, id_autor) VALUES (?, ?)', [
        idLivro,
        idAutor,
      ]);
    }
  }
  if (generos !== undefined) {
    await conn.query('DELETE FROM livro_genero WHERE id_livro = ?', [idLivro]);
    for (const idGenero of generos) {
      await conn.query('INSERT INTO livro_genero (id_livro, id_genero) VALUES (?, ?)', [
        idLivro,
        idGenero,
      ]);
    }
  }
}

function mapearErroSqlLivro(err) {
  if (err.code === 'ER_DUP_ENTRY') {
    return criarErro(409, 'Já existe um livro com este ISBN.');
  }
  if (err.code === 'ER_NO_REFERENCED_ROW_2') {
    return criarErro(400, 'Um ou mais autores ou géneros indicados não existem.');
  }
  return err;
}

async function criar(body) {
  const dados = validarDadosLivro(body);
  const conn = await pool.getConnection();
  let idLivro;

  try {
    await conn.beginTransaction();
    const [resultado] = await conn.query(
      `INSERT INTO livros (titulo, isbn, ano_publicacao, sinopse, num_paginas, capa_url)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        dados.titulo,
        dados.isbn,
        dados.ano_publicacao,
        dados.sinopse,
        dados.num_paginas,
        dados.capa_url,
      ]
    );
    idLivro = resultado.insertId;
    await guardarRelacoes(conn, idLivro, dados.autores, dados.generos);
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw mapearErroSqlLivro(err);
  } finally {
    conn.release();
  }

  return obterPorId(idLivro);
}

async function atualizar(idRaw, body) {
  const id = lerId(idRaw, 'ID do livro');
  const dados = validarDadosLivro(body);
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();
    const [resultado] = await conn.query(
      `UPDATE livros
       SET titulo = ?, isbn = ?, ano_publicacao = ?, sinopse = ?, num_paginas = ?, capa_url = ?
       WHERE id_livro = ?`,
      [
        dados.titulo,
        dados.isbn,
        dados.ano_publicacao,
        dados.sinopse,
        dados.num_paginas,
        dados.capa_url,
        id,
      ]
    );
    if (resultado.affectedRows === 0) {
      throw criarErro(404, 'Livro não encontrado.');
    }
    await guardarRelacoes(conn, id, dados.autores, dados.generos);
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw mapearErroSqlLivro(err);
  } finally {
    conn.release();
  }

  return obterPorId(id);
}

async function remover(idRaw) {
  const id = lerId(idRaw, 'ID do livro');
  const [resultado] = await pool.query('DELETE FROM livros WHERE id_livro = ?', [id]);
  if (resultado.affectedRows === 0) {
    throw criarErro(404, 'Livro não encontrado.');
  }
}

module.exports = { listar, obterPorId, criar, atualizar, remover };
