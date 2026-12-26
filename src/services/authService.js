const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { pool } = require('../config/db');
const config = require('../config/env');
const { criarErro } = require('../middlewares/erros');

// As 3 estantes criadas automaticamente para cada novo utilizador
const ESTANTES_PADRAO = [
  { nome: 'Quero ler', tipo: 'quero_ler' },
  { nome: 'A ler', tipo: 'a_ler' },
  { nome: 'Lido', tipo: 'lido' },
];

// Verificação simples de formato de email (sem expressões regulares)
function emailValido(email) {
  if (typeof email !== 'string') {
    return false;
  }
  if (email.includes(' ')) {
    return false;
  }
  const posArroba = email.indexOf('@');
  if (posArroba <= 0) {
    return false;
  }
  const posPonto = email.indexOf('.', posArroba + 1);
  if (posPonto <= posArroba + 1 || posPonto === email.length - 1) {
    return false;
  }
  return true;
}

// Gera o token JWT que o cliente envia nos pedidos seguintes
function gerarToken(utilizador) {
  const payload = {
    id: utilizador.id_utilizador,
    nome: utilizador.nome,
    email: utilizador.email,
    perfil: utilizador.perfil,
  };

  return jwt.sign(payload, config.jwt.secret, {
    expiresIn: config.jwt.expiresIn,
  });
}

// Cria as 3 estantes padrão dentro de uma transação (usado no registo e no Google OAuth)
async function criarEstantesPadrao(conn, idUtilizador) {
  for (let i = 0; i < ESTANTES_PADRAO.length; i++) {
    const estante = ESTANTES_PADRAO[i];
    await conn.query(
      'INSERT INTO estantes (id_utilizador, nome, tipo) VALUES (?, ?, ?)',
      [idUtilizador, estante.nome, estante.tipo]
    );
  }
}

async function registar(dados) {
  if (!dados) {
    dados = {};
  }

  // 1. Ler e validar os campos enviados
  let nome = '';
  if (typeof dados.nome === 'string') {
    nome = dados.nome.trim();
  }

  let email = '';
  if (typeof dados.email === 'string') {
    email = dados.email.trim().toLowerCase();
  }

  const password = dados.password;

  if (nome.length < 2) {
    throw criarErro(400, 'O nome deve ter pelo menos 2 caracteres.');
  }
  if (!emailValido(email)) {
    throw criarErro(400, 'Email inválido.');
  }
  if (typeof password !== 'string' || password.length < 6) {
    throw criarErro(400, 'A palavra-passe deve ter pelo menos 6 caracteres.');
  }

  // 2. Verificar se já existe algum utilizador com este email
  const [existentes] = await pool.query(
    'SELECT id_utilizador FROM utilizadores WHERE email = ?',
    [email]
  );
  if (existentes.length > 0) {
    throw criarErro(409, 'Este email já está registado.');
  }

  // 3. Encriptar a palavra-passe antes de guardar na base de dados
  const passwordHash = await bcrypt.hash(password, 10);

  // 4. Criar o utilizador e as 3 estantes padrão numa transação
  const conn = await pool.getConnection();
  let idUtilizador = null;

  try {
    await conn.beginTransaction();

    // No registo público o perfil é sempre "leitor"
    const [resultado] = await conn.query(
      'INSERT INTO utilizadores (nome, email, password_hash, perfil) VALUES (?, ?, ?, ?)',
      [nome, email, passwordHash, 'leitor']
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

  // 5. Devolver o token e os dados do utilizador (sem a password)
  const utilizador = {
    id_utilizador: idUtilizador,
    nome: nome,
    email: email,
    perfil: 'leitor',
  };

  return {
    token: gerarToken(utilizador),
    utilizador: utilizador,
  };
}

async function login(dados) {
  if (!dados) {
    dados = {};
  }

  // 1. Ler e validar email e password
  let email = '';
  if (typeof dados.email === 'string') {
    email = dados.email.trim().toLowerCase();
  }

  const password = dados.password;

  if (!email || typeof password !== 'string' || password === '') {
    throw criarErro(400, 'Email e palavra-passe são obrigatórios.');
  }

  // 2. Procurar o utilizador pelo email
  const [linhas] = await pool.query(
    'SELECT id_utilizador, nome, email, password_hash, perfil FROM utilizadores WHERE email = ?',
    [email]
  );

  if (linhas.length === 0) {
    throw criarErro(401, 'Email ou palavra-passe inválidos.');
  }

  const user = linhas[0];

  // Se a conta foi criada só com Google OAuth, não tem password_hash
  if (!user.password_hash) {
    throw criarErro(401, 'Email ou palavra-passe inválidos.');
  }

  // 3. Comparar a password enviada com o hash guardado na base de dados
  const passwordCorreta = await bcrypt.compare(password, user.password_hash);
  if (!passwordCorreta) {
    throw criarErro(401, 'Email ou palavra-passe inválidos.');
  }

  // 4. Devolver o token e os dados do utilizador (sem password_hash)
  const utilizador = {
    id_utilizador: user.id_utilizador,
    nome: user.nome,
    email: user.email,
    perfil: user.perfil,
  };

  return {
    token: gerarToken(utilizador),
    utilizador: utilizador,
  };
}

async function obterPerfil(idUtilizador) {
  // Nunca incluímos password_hash no SELECT do perfil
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
