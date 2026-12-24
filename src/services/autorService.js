const { pool } = require('../config/db');
const { criarErro } = require('../middlewares/erros');
const { lerId, lerPaginacao, formatarPaginacao } = require('../utils/paginacao');

function validarAutor({ nome, biografia } = {}) {
  const nomeLimpo = typeof nome === 'string' ? nome.trim() : '';
  if (nomeLimpo.length < 2) {
    throw criarErro(400, 'O nome do autor deve ter pelo menos 2 caracteres.');
  }
  const bioLimpa = typeof biografia === 'string' && biografia.trim() ? biografia.trim() : null;
  return { nome: nomeLimpo, biografia: bioLimpa };
}

async function listar(query = {}) {
  const { page, limit, offset } = lerPaginacao(query);
  const ordem = query.ordenar === 'nome_desc' ? 'DESC' : 'ASC';
  const termo = typeof query.q === 'string' ? query.q.trim() : '';

  const whereSql = termo ? 'WHERE nome LIKE ?' : '';
  const params = termo ? [`%${termo}%`] : [];

  const [[{ total }]] = await pool.query(
    `SELECT COUNT(*) AS total FROM autores ${whereSql}`,
    params
  );
  const [dados] = await pool.query(
    `SELECT id_autor, nome, biografia FROM autores ${whereSql} ORDER BY nome ${ordem} LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  return { dados, paginacao: formatarPaginacao(total, page, limit) };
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

  const [livros] = await pool.query(
    `SELECT l.id_livro, l.titulo, l.isbn, l.ano_publicacao, l.capa_url
     FROM livros l
     INNER JOIN livro_autor la ON la.id_livro = l.id_livro
     WHERE la.id_autor = ?
     ORDER BY l.titulo ASC`,
    [id]
  );

  return { ...autores[0], livros };
}

async function criar(body) {
  const { nome, biografia } = validarAutor(body);
  const [resultado] = await pool.query(
    'INSERT INTO autores (nome, biografia) VALUES (?, ?)',
    [nome, biografia]
  );
  return { id_autor: resultado.insertId, nome, biografia };
}

async function atualizar(idRaw, body) {
  const id = lerId(idRaw, 'ID do autor');
  const { nome, biografia } = validarAutor(body);
  const [resultado] = await pool.query(
    'UPDATE autores SET nome = ?, biografia = ? WHERE id_autor = ?',
    [nome, biografia, id]
  );
  if (resultado.affectedRows === 0) {
    throw criarErro(404, 'Autor não encontrado.');
  }
  return { id_autor: id, nome, biografia };
}

async function remover(idRaw) {
  const id = lerId(idRaw, 'ID do autor');
  const [resultado] = await pool.query('DELETE FROM autores WHERE id_autor = ?', [id]);
  if (resultado.affectedRows === 0) {
    throw criarErro(404, 'Autor não encontrado.');
  }
}

module.exports = { listar, obterPorId, criar, atualizar, remover };
