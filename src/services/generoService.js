const { pool } = require('../config/db');
const { criarErro } = require('../middlewares/erros');
const { lerId } = require('../utils/paginacao');

function validarGenero(dados) {
  if (!dados) {
    dados = {};
  }

  let nome = '';
  if (typeof dados.nome === 'string') {
    nome = dados.nome.trim();
  }

  if (nome.length < 2) {
    throw criarErro(400, 'O nome do género deve ter pelo menos 2 caracteres.');
  }

  return nome;
}

async function listar() {
  const [linhas] = await pool.query(
    `SELECT g.id_genero, g.nome, COUNT(lg.id_livro) AS total_livros
     FROM generos g
     LEFT JOIN livro_genero lg ON lg.id_genero = g.id_genero
     GROUP BY g.id_genero, g.nome
     ORDER BY g.nome ASC`
  );

  // Converter total_livros para número
  const dados = [];
  for (let i = 0; i < linhas.length; i++) {
    dados.push({
      id_genero: linhas[i].id_genero,
      nome: linhas[i].nome,
      total_livros: Number(linhas[i].total_livros),
    });
  }

  return { dados: dados };
}

async function obterPorId(idRaw) {
  const id = lerId(idRaw, 'ID do género');

  const [linhas] = await pool.query(
    'SELECT id_genero, nome FROM generos WHERE id_genero = ?',
    [id]
  );

  if (linhas.length === 0) {
    throw criarErro(404, 'Género não encontrado.');
  }

  return linhas[0];
}

async function criar(body) {
  const nome = validarGenero(body);

  try {
    const [resultado] = await pool.query(
      'INSERT INTO generos (nome) VALUES (?)',
      [nome]
    );
    return {
      id_genero: resultado.insertId,
      nome: nome,
    };
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      throw criarErro(409, 'Este género já existe.');
    }
    throw err;
  }
}

async function atualizar(idRaw, body) {
  const id = lerId(idRaw, 'ID do género');
  const nome = validarGenero(body);

  try {
    const [resultado] = await pool.query(
      'UPDATE generos SET nome = ? WHERE id_genero = ?',
      [nome, id]
    );
    if (resultado.affectedRows === 0) {
      throw criarErro(404, 'Género não encontrado.');
    }
    return {
      id_genero: id,
      nome: nome,
    };
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      throw criarErro(409, 'Este género já existe.');
    }
    throw err;
  }
}

async function remover(idRaw) {
  const id = lerId(idRaw, 'ID do género');

  const [resultado] = await pool.query(
    'DELETE FROM generos WHERE id_genero = ?',
    [id]
  );

  if (resultado.affectedRows === 0) {
    throw criarErro(404, 'Género não encontrado.');
  }
}

module.exports = {
  listar,
  obterPorId,
  criar,
  atualizar,
  remover,
};
