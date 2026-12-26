const jwt = require('jsonwebtoken');
const config = require('../config/env');

// Verifica se o pedido traz um token JWT válido no header Authorization
function autenticar(req, res, next) {
  const header = req.headers.authorization;

  if (!header) {
    return res.status(401).json({ erro: 'Token de autenticação em falta.' });
  }

  // O header tem de vir no formato: "Bearer <token>"
  const partes = header.split(' ');
  if (partes.length !== 2 || partes[0] !== 'Bearer' || partes[1] === '') {
    return res.status(401).json({ erro: 'Token de autenticação em falta.' });
  }

  const token = partes[1];

  try {
    const dadosToken = jwt.verify(token, config.jwt.secret);

    // Guardamos os dados do utilizador em req.utilizador para os próximos middlewares/controllers
    req.utilizador = {
      id: dadosToken.id,
      nome: dadosToken.nome,
      email: dadosToken.email,
      perfil: dadosToken.perfil,
    };

    return next();
  } catch (erro) {
    return res.status(401).json({ erro: 'Token inválido ou expirado.' });
  }
}

// Bloqueia o acesso se o utilizador autenticado não for administrador
function apenasAdmin(req, res, next) {
  if (!req.utilizador || req.utilizador.perfil !== 'administrador') {
    return res.status(403).json({ erro: 'Acesso reservado a administradores.' });
  }

  return next();
}

module.exports = {
  autenticar,
  apenasAdmin,
};
