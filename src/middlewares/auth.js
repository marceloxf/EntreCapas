const jwt = require('jsonwebtoken');
const config = require('../config/env');

// Valida o header "Authorization: Bearer <token>" e guarda o utilizador em req.utilizador.
function autenticar(req, res, next) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    return res.status(401).json({ erro: 'Token de autenticação em falta.' });
  }

  const token = header.slice(7).trim();
  if (!token) {
    return res.status(401).json({ erro: 'Token de autenticação em falta.' });
  }

  try {
    const payload = jwt.verify(token, config.jwt.secret);
    req.utilizador = {
      id: payload.id,
      nome: payload.nome,
      email: payload.email,
      perfil: payload.perfil,
    };
    return next();
  } catch {
    return res.status(401).json({ erro: 'Token inválido ou expirado.' });
  }
}

// Deve ser usado depois de "autenticar" para proteger rotas do backoffice.
function apenasAdmin(req, res, next) {
  if (!req.utilizador || req.utilizador.perfil !== 'administrador') {
    return res.status(403).json({ erro: 'Acesso reservado a administradores.' });
  }
  return next();
}

module.exports = { autenticar, apenasAdmin };
