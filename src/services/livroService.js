const { pool } = require('../config/db');
const { criarErro } = require('../middlewares/erros');
const { lerId, lerPaginacao, formatarPaginacao } = require('../utils/paginacao');

// Escolhe a cláusula ORDER BY de forma segura (impede SQL injection)
function obterOrderBy(criterio) {
  if (!criterio || criterio === 'titulo_asc') {
    return 'l.titulo ASC';
  }
  if (criterio === 'titulo_desc') {
    return 'l.titulo DESC';
  }
  if (criterio === 'ano_desc') {
    return 'l.ano_publicacao DESC, l.titulo ASC';
  }
  if (criterio === 'ano_asc') {
    return 'l.ano_publicacao ASC, l.titulo ASC';
  }
  if (criterio === 'classificacao_desc') {
    return 'classificacao_media DESC, total_criticas DESC, l.titulo ASC';
  }
  if (criterio === 'recentes') {
    return 'l.id_livro DESC';
  }

  throw criarErro(400, 'Critério de ordenação inválido.');
}

// Valida uma lista de IDs (ex.: autores ou géneros) e remove duplicados
function normalizarListaIds(lista, nome) {
  if (lista === undefined) {
    return undefined;
  }
  if (!Array.isArray(lista)) {
    throw criarErro(400, nome + ' deve ser uma lista de IDs.');
  }

  const resultado = [];
  for (let i = 0; i < lista.length; i++) {
    const id = lerId(lista[i], nome);
    if (!resultado.includes(id)) {
      resultado.push(id);
    }
  }

  return resultado;
}

function validarDadosLivro(body) {
  if (!body) {
    body = {};
  }

  // 1. Título obrigatório
  let titulo = '';
  if (typeof body.titulo === 'string') {
    titulo = body.titulo.trim();
  }
  if (titulo === '') {
    throw criarErro(400, 'O título do livro é obrigatório.');
  }

  // 2. ISBN obrigatório (sem espaços nem hífenes)
  let isbnLimpo = '';
  if (typeof body.isbn === 'string') {
    isbnLimpo = body.isbn.replaceAll(' ', '').replaceAll('-', '');
  }
  if (isbnLimpo.length < 10 || isbnLimpo.length > 20) {
    throw criarErro(400, 'O ISBN deve ter entre 10 e 20 caracteres.');
  }

  // 3. Ano de publicação (opcional)
  let anoPublicacao = null;
  if (body.ano_publicacao !== undefined && body.ano_publicacao !== null && body.ano_publicacao !== '') {
    anoPublicacao = Number(body.ano_publicacao);
    if (!Number.isInteger(anoPublicacao) || anoPublicacao < 1000 || anoPublicacao > 2100) {
      throw criarErro(400, 'Ano de publicação inválido.');
    }
  }

  // 4. Número de páginas (opcional)
  let numPaginas = null;
  if (body.num_paginas !== undefined && body.num_paginas !== null && body.num_paginas !== '') {
    numPaginas = Number(body.num_paginas);
    if (!Number.isInteger(numPaginas) || numPaginas < 1) {
      throw criarErro(400, 'O número de páginas deve ser um inteiro positivo.');
    }
  }

  // 5. Sinopse (opcional)
  let sinopse = null;
  if (typeof body.sinopse === 'string' && body.sinopse.trim() !== '') {
    sinopse = body.sinopse.trim();
  }

  // 6. URL da capa (opcional)
  let capaUrl = null;
  if (typeof body.capa_url === 'string' && body.capa_url.trim() !== '') {
    capaUrl = body.capa_url.trim();
    const urlValida =
      capaUrl.startsWith('http://') ||
      capaUrl.startsWith('https://') ||
      capaUrl.startsWith('/');
    if (!urlValida) {
      throw criarErro(400, 'URL da capa inválida.');
    }
  }

  return {
    titulo: titulo,
    isbn: isbnLimpo,
    ano_publicacao: anoPublicacao,
    sinopse: sinopse,
    num_paginas: numPaginas,
    capa_url: capaUrl,
    autores: normalizarListaIds(body.autores, 'Autores'),
    generos: normalizarListaIds(body.generos, 'Géneros'),
  };
}

// Junta a lista de autores e géneros a cada livro devolvido na listagem
async function anexarAutoresEGeneros(livros) {
  if (livros.length === 0) {
    return livros;
  }

  const ids = [];
  for (let i = 0; i < livros.length; i++) {
    ids.push(livros[i].id_livro);
  }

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

  const resultado = [];
  for (let i = 0; i < livros.length; i++) {
    const livro = livros[i];
    const autoresDoLivro = [];
    const generosDoLivro = [];

    for (let j = 0; j < autoresRows.length; j++) {
      if (autoresRows[j].id_livro === livro.id_livro) {
        autoresDoLivro.push({
          id_autor: autoresRows[j].id_autor,
          nome: autoresRows[j].nome,
        });
      }
    }

    for (let j = 0; j < generosRows.length; j++) {
      if (generosRows[j].id_livro === livro.id_livro) {
        generosDoLivro.push({
          id_genero: generosRows[j].id_genero,
          nome: generosRows[j].nome,
        });
      }
    }

    resultado.push({
      id_livro: livro.id_livro,
      titulo: livro.titulo,
      isbn: livro.isbn,
      ano_publicacao: livro.ano_publicacao,
      sinopse: livro.sinopse,
      num_paginas: livro.num_paginas,
      capa_url: livro.capa_url,
      classificacao_media: Number(livro.classificacao_media),
      total_criticas: Number(livro.total_criticas),
      autores: autoresDoLivro,
      generos: generosDoLivro,
    });
  }

  return resultado;
}

async function listar(query) {
  if (!query) {
    query = {};
  }

  const pag = lerPaginacao(query);
  const orderBy = obterOrderBy(query.ordenar);

  // 1. Montar os filtros opcionais
  const condicoes = [];
  const paramsWhere = [];

  if (typeof query.q === 'string' && query.q.trim() !== '') {
    const termo = '%' + query.q.trim() + '%';
    condicoes.push('(l.titulo LIKE ? OR l.isbn LIKE ?)');
    paramsWhere.push(termo, termo);
  }

  if (query.genero !== undefined && query.genero !== '') {
    const idGenero = lerId(query.genero, 'Género');
    condicoes.push('l.id_livro IN (SELECT id_livro FROM livro_genero WHERE id_genero = ?)');
    paramsWhere.push(idGenero);
  }

  if (query.autor !== undefined && query.autor !== '') {
    const idAutor = lerId(query.autor, 'Autor');
    condicoes.push('l.id_livro IN (SELECT id_livro FROM livro_autor WHERE id_autor = ?)');
    paramsWhere.push(idAutor);
  }

  let whereSql = '';
  if (condicoes.length > 0) {
    whereSql = 'WHERE ' + condicoes.join(' AND ');
  }

  // 2. Filtro de classificação mínima (usa HAVING porque é uma média calculada)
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

  // 3. Contar o total de livros que cumprem os filtros
  const paramsContagem = paramsWhere.concat(paramsHaving);
  const [linhasTotal] = await pool.query(
    `SELECT COUNT(*) AS total FROM (
       SELECT l.id_livro
       FROM livros l
       LEFT JOIN criticas c ON c.id_livro = l.id_livro
       ${whereSql}
       GROUP BY l.id_livro
       ${havingSql}
     ) AS sub`,
    paramsContagem
  );
  const total = linhasTotal[0].total;

  // 4. Ir buscar os livros da página pedida
  const paramsLista = paramsContagem.concat([pag.limit, pag.offset]);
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
    paramsLista
  );

  const dados = await anexarAutoresEGeneros(linhas);

  return {
    dados: dados,
    paginacao: formatarPaginacao(total, pag.page, pag.limit),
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

  const livro = linhas[0];
  return {
    id_livro: livro.id_livro,
    titulo: livro.titulo,
    isbn: livro.isbn,
    ano_publicacao: livro.ano_publicacao,
    sinopse: livro.sinopse,
    num_paginas: livro.num_paginas,
    capa_url: livro.capa_url,
    classificacao_media: Number(livro.classificacao_media),
    total_criticas: Number(livro.total_criticas),
    autores: autores,
    generos: generos,
  };
}

// Atualiza as tabelas de ligação livro_autor e livro_genero
async function guardarRelacoes(conn, idLivro, autores, generos) {
  if (autores !== undefined) {
    await conn.query('DELETE FROM livro_autor WHERE id_livro = ?', [idLivro]);
    for (let i = 0; i < autores.length; i++) {
      await conn.query(
        'INSERT INTO livro_autor (id_livro, id_autor) VALUES (?, ?)',
        [idLivro, autores[i]]
      );
    }
  }

  if (generos !== undefined) {
    await conn.query('DELETE FROM livro_genero WHERE id_livro = ?', [idLivro]);
    for (let i = 0; i < generos.length; i++) {
      await conn.query(
        'INSERT INTO livro_genero (id_livro, id_genero) VALUES (?, ?)',
        [idLivro, generos[i]]
      );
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
  let idLivro = null;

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

  const [resultado] = await pool.query(
    'DELETE FROM livros WHERE id_livro = ?',
    [id]
  );

  if (resultado.affectedRows === 0) {
    throw criarErro(404, 'Livro não encontrado.');
  }
}

module.exports = {
  listar,
  obterPorId,
  criar,
  atualizar,
  remover,
};
