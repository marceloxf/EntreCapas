const config = require('../config/env');
const { criarErro } = require('../middlewares/erros');
const authService = require('../services/authService');
const oauthService = require('../services/oauthService');

function lerCookie(req, nome) {
  const cookies = (req.headers.cookie || '').split(';');
  for (const par of cookies) {
    const [chave, ...resto] = par.trim().split('=');
    if (chave === nome) return decodeURIComponent(resto.join('='));
  }
  return null;
}

function cookieOAuthState(valor, maxAge) {
  const secure = config.appUrl.startsWith('https://') ? '; Secure' : '';
  return `oauth_state=${valor}; HttpOnly; SameSite=Lax; Path=/api/auth/google/callback; Max-Age=${maxAge}${secure}`;
}

async function registar(req, res) {
  const resultado = await authService.registar(req.body);
  return res.status(201).json(resultado);
}

async function login(req, res) {
  const resultado = await authService.login(req.body);
  return res.status(200).json(resultado);
}

async function me(req, res) {
  const utilizador = await authService.obterPerfil(req.utilizador.id);
  return res.status(200).json(utilizador);
}

function iniciarGoogle(req, res) {
  const state = oauthService.gerarState();
  const url = oauthService.obterUrlGoogle(state);
  res.setHeader('Set-Cookie', cookieOAuthState(state, 600));
  return res.redirect(url);
}

async function callbackGoogle(req, res) {
  res.setHeader('Set-Cookie', cookieOAuthState('', 0));

  if (req.query.error) {
    throw criarErro(400, 'Autenticação Google cancelada ou recusada.');
  }

  const { code, state } = req.query;
  const stateCookie = lerCookie(req, 'oauth_state');
  if (!code || !state || state !== stateCookie) {
    throw criarErro(400, 'Estado OAuth inválido. Tenta novamente.');
  }

  const { token } = await oauthService.autenticarComGoogle(String(code));
  // O fragmento #token= evita enviar o JWT em query strings/logs do servidor.
  return res.redirect(`${config.appUrl}/login.html#token=${encodeURIComponent(token)}`);
}

module.exports = { registar, login, me, iniciarGoogle, callbackGoogle };
