const { pool } = require('../config/db');
const { criarErro } = require('../middlewares/erros');
const { lerId } = require('../utils/paginacao');

// Conta os registos principais para mostrar nos cartões do painel administrativo
async function obterResumo() {
  const [livrosRows] = await pool.query('SELECT COUNT(*) AS total FROM livros');
  const [autoresRows] = await pool.query('SELECT COUNT(*) AS total FROM autores');
  const [generosRows] = await pool.query('SELECT COUNT(*) AS total FROM generos');
  const [utilizadoresRows] = await pool.query('SELECT COUNT(*) AS total FROM utilizadores');
  const [criticasRows] = await pool.query('SELECT COUNT(*) AS total FROM criticas');
  const [clubesRows] = await pool.query('SELECT COUNT(*) AS total FROM clubes');
  const [sessoesRows] = await pool.query('SELECT COUNT(*) AS total FROM sessoes_leitura');

  return {
    livros: Number(livrosRows[0].total),
    autores: Number(autoresRows[0].total),
    generos: Number(generosRows[0].total),
    utilizadores: Number(utilizadoresRows[0].total),
    criticas: Number(criticasRows[0].total),
    clubes: Number(clubesRows[0].total),
    sessoes: Number(sessoesRows[0].total),
  };
}

// Lista todos os utilizadores (sem nunca devolver password_hash)
async function listarUtilizadores() {
  const [dados] = await pool.query(
    `SELECT id_utilizador, nome, email, perfil, oauth_provider, data_registo
     FROM utilizadores
     ORDER BY data_registo DESC`
  );

  return { dados: dados };
}

// Altera o perfil de um utilizador entre 'leitor' e 'administrador'
async function alterarPerfil(idUtilizadorRaw, idAdminAtual, body) {
  if (!body) {
    body = {};
  }

  const idUtilizador = lerId(idUtilizadorRaw, 'ID do utilizador');
  const perfil = body.perfil;

  if (perfil !== 'leitor' && perfil !== 'administrador') {
    throw criarErro(400, 'Perfil inválido. Usa "leitor" ou "administrador".');
  }

  // Impedimos o administrador de retirar o próprio acesso ao backoffice
  if (idUtilizador === idAdminAtual && perfil !== 'administrador') {
    throw criarErro(400, 'Não podes remover o teu próprio perfil de administrador.');
  }

  const [resultado] = await pool.query(
    'UPDATE utilizadores SET perfil = ? WHERE id_utilizador = ?',
    [perfil, idUtilizador]
  );

  if (resultado.affectedRows === 0) {
    throw criarErro(404, 'Utilizador não encontrado.');
  }

  return {
    id_utilizador: idUtilizador,
    perfil: perfil,
  };
}

module.exports = {
  obterResumo,
  listarUtilizadores,
  alterarPerfil,
};
