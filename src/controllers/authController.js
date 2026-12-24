const authService = require('../services/authService');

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

module.exports = { registar, login, me };
