const config = require('../config/env');
const { criarErro } = require('../middlewares/erros');
const authService = require('../services/authService');
const oauthService = require('../services/oauthService');

// Procura um cookie pelo nome no header "Cookie" do pedido
function lerCookie(req, nome) {
  const headerCookies = req.headers.cookie;
  if (!headerCookies) {
    return null;
  }

  const lista = headerCookies.split(';');
  for (let i = 0; i < lista.length; i++) {
    const par = lista[i].trim();
    const posIgual = par.indexOf('=');
    if (posIgual > 0) {
      const chave = par.slice(0, posIgual);
      const valor = par.slice(posIgual + 1);
      if (chave === nome) {
        return decodeURIComponent(valor);
      }
    }
  }

  return null;
}

// Monta o texto do cookie usado para validar o parâmetro state do Google OAuth
function criarCookieState(valor, maxAge) {
  let cookie =
    'oauth_state=' +
    valor +
    '; HttpOnly; SameSite=Lax; Path=/api/auth/google/callback; Max-Age=' +
    maxAge;

  if (config.appUrl.startsWith('https://')) {
    cookie = cookie + '; Secure';
  }

  return cookie;
}

async function registar(req, res, next) {
  try {
    const resultado = await authService.registar(req.body);
    return res.status(201).json(resultado);
  } catch (erro) {
    return next(erro);
  }
}

async function login(req, res, next) {
  try {
    const resultado = await authService.login(req.body);
    return res.status(200).json(resultado);
  } catch (erro) {
    return next(erro);
  }
}

async function me(req, res, next) {
  try {
    const utilizador = await authService.obterPerfil(req.utilizador.id);
    return res.status(200).json(utilizador);
  } catch (erro) {
    return next(erro);
  }
}

function iniciarGoogle(req, res, next) {
  try {
    const state = oauthService.gerarState();
    const url = oauthService.obterUrlGoogle(state);
    res.setHeader('Set-Cookie', criarCookieState(state, 600));
    return res.redirect(url);
  } catch (erro) {
    return next(erro);
  }
}

async function callbackGoogle(req, res, next) {
  try {
    // Limpa o cookie assim que o callback chega
    res.setHeader('Set-Cookie', criarCookieState('', 0));

    if (req.query.error) {
      throw criarErro(400, 'Autenticação Google cancelada ou recusada.');
    }

    const code = req.query.code;
    const state = req.query.state;
    const stateCookie = lerCookie(req, 'oauth_state');

    if (!code || !state || state !== stateCookie) {
      throw criarErro(400, 'Estado OAuth inválido. Tenta novamente.');
    }

    const resultado = await oauthService.autenticarComGoogle(String(code));
    // Usamos #token= para o token não aparecer nos logs do servidor
    const urlDestino = config.appUrl + '/login.html#token=' + encodeURIComponent(resultado.token);
    return res.redirect(urlDestino);
  } catch (erro) {
    return next(erro);
  }
}

module.exports = {
  registar,
  login,
  me,
  iniciarGoogle,
  callbackGoogle,
};
