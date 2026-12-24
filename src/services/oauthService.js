const crypto = require('node:crypto');
const { pool } = require('../config/db');
const config = require('../config/env');
const { criarErro } = require('../middlewares/erros');
const { gerarToken, criarEstantesPadrao } = require('./authService');

function validarConfiguracaoGoogle() {
  if (!config.google.clientId || !config.google.clientSecret) {
    throw criarErro(503, 'Google OAuth não está configurado no servidor.');
  }
}

function gerarState() {
  return crypto.randomBytes(16).toString('hex');
}

function obterUrlGoogle(state) {
  validarConfiguracaoGoogle();
  const params = new URLSearchParams({
    client_id: config.google.clientId,
    redirect_uri: config.google.redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    prompt: 'select_account',
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

async function obterPerfilGoogle(code) {
  validarConfiguracaoGoogle();

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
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
    headers: { Authorization: `Bearer ${tokenData.access_token}` },
  });
  if (!perfilRes.ok) {
    throw criarErro(401, 'Não foi possível obter os dados da conta Google.');
  }
  const dados = await perfilRes.json();

  if (!dados.sub || !dados.email || dados.email_verified === false) {
    throw criarErro(401, 'Conta Google sem email verificado.');
  }

  const email = dados.email.trim().toLowerCase();
  const nome = (dados.name || email.split('@')[0]).trim();
  return { oauthId: String(dados.sub), email, nome };
}

async function encontrarOuCriarUtilizadorGoogle({ oauthId, email, nome }) {
  const [linhas] = await pool.query(
    `SELECT id_utilizador, nome, email, perfil, oauth_provider, oauth_id
     FROM utilizadores
     WHERE (oauth_provider = 'google' AND oauth_id = ?) OR email = ?
     LIMIT 1`,
    [oauthId, email]
  );

  if (linhas.length > 0) {
    const user = linhas[0];
    // Se a conta já existia por email/password, ligamos também o ID Google.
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
    return { token: gerarToken(utilizador), utilizador };
  }

  const conn = await pool.getConnection();
  let idUtilizador;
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
    nome,
    email,
    perfil: 'leitor',
  };
  return { token: gerarToken(utilizador), utilizador };
}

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
