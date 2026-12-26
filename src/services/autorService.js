const { pool } = require('../config/db');
const { criarErro } = require('../middlewares/erros');
const { lerId, lerPaginacao, formatarPaginacao } = require('../utils/paginacao');

function validarAutor(dados) {
  if (!dados) {
    dados = {};
  }

  let nome = '';
  if (typeof dados.nome === 'string') {
    nome = dados.nome.trim();
  }

  if (nome.length < 2) {
    throw criarErro(400, 'O nome do autor deve ter pelo menos 2 caracteres.');
  }

  let biografia = null;
  if (typeof dados.biografia === 'string' && dados.biografia.trim() !== '') {
    biografia = dados.biografia.trim();
  }

  return {
    nome: nome,
    biografia: biografia,
  };
}

async function listar(query) {
  if (!query) {
    query = {};
  }

  const pag = lerPaginacao(query);

  let ordem = 'ASC';
  if (query.ordenar === 'nome_desc') {
    ordem = 'DESC';
  }

  let termo = '';
  if (typeof query.q === 'string') {
    termo = query.q.trim();
  }

  let whereSql = '';
  const params = [];
  if (termo !== '') {
    whereSql = 'WHERE nome LIKE ?';
    params.push('%' + termo + '%');
  }

  // 1. Contar o total de autores (para calcular o número de páginas)
  const [linhasTotal] = await pool.query(
    'SELECT COUNT(*) AS total FROM autores ' + whereSql,
    params
  );
  const total = linhasTotal[0].total;

  // 2. Ir buscar apenas a página pedida
  const paramsLista = params.concat([pag.limit, pag.offset]);
  const [dados] = await pool.query(
    'SELECT id_autor, nome, biografia FROM autores ' +
      whereSql +
      ' ORDER BY nome ' +
      ordem +
      ' LIMIT ? OFFSET ?',
    paramsLista
  );

  return {
    dados: dados,
    paginacao: formatarPaginacao(total, pag.page, pag.limit),
  };
}

async function obterPorId(idRaw) {
  const id = lerId(idRaw, 'ID do autor');

  const [autores] = await pool.query(
    'SELECT id_autor, nome, biografia FROM autores WHERE id_autor = ?',
    [id]
  );

  if (autores.length === 0) {
    throw criarErro(404, 'Autor não encontrado.');
  }

  // Ir também buscar os livros escritos por este autor
  const [livros] = await pool.query(
    `SELECT l.id_livro, l.titulo, l.isbn, l.ano_publicacao, l.capa_url
     FROM livros l
     INNER JOIN livro_autor la ON la.id_livro = l.id_livro
     WHERE la.id_autor = ?
     ORDER BY l.titulo ASC`,
    [id]
  );

  const autor = autores[0];
  return {
    id_autor: autor.id_autor,
    nome: autor.nome,
    biografia: autor.biografia,
    livros: livros,
  };
}

async function criar(body) {
  const dados = validarAutor(body);

  const [resultado] = await pool.query(
    'INSERT INTO autores (nome, biografia) VALUES (?, ?)',
    [dados.nome, dados.biografia]
  );

  return {
    id_autor: resultado.insertId,
    nome: dados.nome,
    biografia: dados.biografia,
  };
}

async function atualizar(idRaw, body) {
  const id = lerId(idRaw, 'ID do autor');
  const dados = validarAutor(body);

  const [resultado] = await pool.query(
    'UPDATE autores SET nome = ?, biografia = ? WHERE id_autor = ?',
    [dados.nome, dados.biografia, id]
  );

  if (resultado.affectedRows === 0) {
    throw criarErro(404, 'Autor não encontrado.');
  }

  return {
    id_autor: id,
    nome: dados.nome,
    biografia: dados.biografia,
  };
}

async function remover(idRaw) {
  const id = lerId(idRaw, 'ID do autor');

  const [resultado] = await pool.query(
    'DELETE FROM autores WHERE id_autor = ?',
    [id]
  );

  if (resultado.affectedRows === 0) {
    throw criarErro(404, 'Autor não encontrado.');
  }
}

module.exports = {
  listar,
  obterPorId,
  criar,
  atualizar,
  remover,
};
