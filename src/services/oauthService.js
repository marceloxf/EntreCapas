const crypto = require('node:crypto');
const { pool } = require('../config/db');
const config = require('../config/env');
const { criarErro } = require('../middlewares/erros');
const { gerarToken, criarEstantesPadrao } = require('./authService');

// Verifica se as chaves da Google estão preenchidas no .env
function validarConfiguracaoGoogle() {
  if (!config.google.clientId || !config.google.clientSecret) {
    throw criarErro(503, 'Google OAuth não está configurado no servidor.');
  }
}

// Gera um código aleatório (state) para proteger o login contra ataques CSRF
function gerarState() {
  return crypto.randomBytes(16).toString('hex');
}

// Passo 1: monta o endereço de login da Google para redirecionar o utilizador
function obterUrlGoogle(state) {
  validarConfiguracaoGoogle();

  const params = new URLSearchParams({
    client_id: config.google.clientId,
    redirect_uri: config.google.redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    state: state,
    prompt: 'select_account',
  });

  return 'https://accounts.google.com/o/oauth2/v2/auth?' + params.toString();
}

// Passo 2: troca o código recebido da Google por um access_token e pede o perfil
async function obterPerfilGoogle(code) {
  validarConfiguracaoGoogle();

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code: code,
      client_id: config.google.clientId,
      client_secret: config.google.clientSecret,
      redirect_uri: config.google.redirectUri,
      grant_type: 'authorization_code',
    }),
  });

  if (!tokenRes.ok) {
    throw criarErro(401, 'Não foi possível validar o código Google OAuth.');
  }

  const tokenData = await tokenRes.json();
  if (!tokenData.access_token) {
    throw criarErro(401, 'Não foi possível validar o código Google OAuth.');
  }

  const perfilRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: 'Bearer ' + tokenData.access_token },
  });

  if (!perfilRes.ok) {
    throw criarErro(401, 'Não foi possível obter os dados da conta Google.');
  }

  const dados = await perfilRes.json();
  if (!dados.sub || !dados.email || dados.email_verified === false) {
    throw criarErro(401, 'Conta Google sem email verificado.');
  }

  const email = dados.email.trim().toLowerCase();
  let nome = email.split('@')[0];
  if (dados.name && dados.name.trim()) {
    nome = dados.name.trim();
  }

  return {
    oauthId: String(dados.sub),
    email: email,
    nome: nome,
  };
}

// Passo 3: procura o utilizador na BD local; se não existir, cria conta + 3 estantes
async function encontrarOuCriarUtilizadorGoogle(perfil) {
  const oauthId = perfil.oauthId;
  const email = perfil.email;
  const nome = perfil.nome;

  const [linhas] = await pool.query(
    `SELECT id_utilizador, nome, email, perfil, oauth_provider, oauth_id
     FROM utilizadores
     WHERE (oauth_provider = 'google' AND oauth_id = ?) OR email = ?
     LIMIT 1`,
    [oauthId, email]
  );

  // Se já existe uma conta na nossa BD
  if (linhas.length > 0) {
    const user = linhas[0];

    // Se antes só tinha login por email/password, associamos também o ID Google
    if (!user.oauth_id) {
      await pool.query(
        'UPDATE utilizadores SET oauth_provider = ?, oauth_id = ? WHERE id_utilizador = ?',
        ['google', oauthId, user.id_utilizador]
      );
    }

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

  // Se não existe, criamos o utilizador novo e as 3 estantes padrão numa transação
  const conn = await pool.getConnection();
  let idUtilizador = null;

  try {
    await conn.beginTransaction();

    const [resultado] = await conn.query(
      `INSERT INTO utilizadores (nome, email, password_hash, oauth_provider, oauth_id, perfil)
       VALUES (?, ?, NULL, 'google', ?, 'leitor')`,
      [nome, email, oauthId]
    );
    idUtilizador = resultado.insertId;

    await criarEstantesPadrao(conn, idUtilizador);
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }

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

// Função principal chamada no callback da Google
async function autenticarComGoogle(code) {
  const perfil = await obterPerfilGoogle(code);
  return encontrarOuCriarUtilizadorGoogle(perfil);
}

module.exports = {
  gerarState,
  obterUrlGoogle,
  encontrarOuCriarUtilizadorGoogle,
  autenticarComGoogle,
};
