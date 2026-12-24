const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { pool } = require('../config/db');
const config = require('../config/env');
const { criarErro } = require('../middlewares/erros');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ESTANTES_PADRAO = [
  ['Quero ler', 'quero_ler'],
  ['A ler', 'a_ler'],
  ['Lido', 'lido'],
];

function gerarToken(utilizador) {
  return jwt.sign(
    {
      id: utilizador.id_utilizador,
      nome: utilizador.nome,
      email: utilizador.email,
      perfil: utilizador.perfil,
    },
    config.jwt.secret,
    { expiresIn: config.jwt.expiresIn }
  );
}

// Reutilizado no registo normal e no login com Google OAuth.
async function criarEstantesPadrao(conn, idUtilizador) {
  for (const [nome, tipo] of ESTANTES_PADRAO) {
    await conn.query(
      'INSERT INTO estantes (id_utilizador, nome, tipo) VALUES (?, ?, ?)',
      [idUtilizador, nome, tipo]
    );
  }
}

async function registar({ nome, email, password } = {}) {
  const nomeLimpo = typeof nome === 'string' ? nome.trim() : '';
  const emailLimpo = typeof email === 'string' ? email.trim().toLowerCase() : '';

  if (nomeLimpo.length < 2) {
    throw criarErro(400, 'O nome deve ter pelo menos 2 caracteres.');
  }
  if (!EMAIL_REGEX.test(emailLimpo)) {
    throw criarErro(400, 'Email inválido.');
  }
  if (typeof password !== 'string' || password.length < 6) {
    throw criarErro(400, 'A palavra-passe deve ter pelo menos 6 caracteres.');
  }

  const [existentes] = await pool.query(
    'SELECT id_utilizador FROM utilizadores WHERE email = ?',
    [emailLimpo]
  );
  if (existentes.length > 0) {
    throw criarErro(409, 'Este email já está registado.');
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const conn = await pool.getConnection();
  let idUtilizador;

  try {
    await conn.beginTransaction();
    // O perfil é sempre 'leitor' no registo público.
    const [resultado] = await conn.query(
      'INSERT INTO utilizadores (nome, email, password_hash, perfil) VALUES (?, ?, ?, ?)',
      [nomeLimpo, emailLimpo, passwordHash, 'leitor']
    );
    idUtilizador = resultado.insertId;
    await criarEstantesPadrao(conn, idUtilizador);
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    if (err.code === 'ER_DUP_ENTRY') {
      throw criarErro(409, 'Este email já está registado.');
    }
    throw err;
  } finally {
    conn.release();
  }

  const utilizador = {
    id_utilizador: idUtilizador,
    nome: nomeLimpo,
    email: emailLimpo,
    perfil: 'leitor',
  };

  return { token: gerarToken(utilizador), utilizador };
}

async function login({ email, password } = {}) {
  const emailLimpo = typeof email === 'string' ? email.trim().toLowerCase() : '';
  if (!emailLimpo || typeof password !== 'string' || !password) {
    throw criarErro(400, 'Email e palavra-passe são obrigatórios.');
  }

  const [linhas] = await pool.query(
    'SELECT id_utilizador, nome, email, password_hash, perfil FROM utilizadores WHERE email = ?',
    [emailLimpo]
  );
  const user = linhas[0];

  if (!user || !user.password_hash) {
    throw criarErro(401, 'Email ou palavra-passe inválidos.');
  }

  const passwordCorreta = await bcrypt.compare(password, user.password_hash);
  if (!passwordCorreta) {
    throw criarErro(401, 'Email ou palavra-passe inválidos.');
  }

  const utilizador = {
    id_utilizador: user.id_utilizador,
    nome: user.nome,
    email: user.email,
    perfil: user.perfil,
  };

  return { token: gerarToken(utilizador), utilizador };
}

async function obterPerfil(idUtilizador) {
  const [linhas] = await pool.query(
    'SELECT id_utilizador, nome, email, perfil, oauth_provider, data_registo FROM utilizadores WHERE id_utilizador = ?',
    [idUtilizador]
  );
  if (linhas.length === 0) {
    throw criarErro(404, 'Utilizador não encontrado.');
  }
  return linhas[0];
}

module.exports = {
  gerarToken,
  criarEstantesPadrao,
  registar,
  login,
  obterPerfil,
};
