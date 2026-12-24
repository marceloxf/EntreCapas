const autorService = require('../services/autorService');

async function listar(req, res) {
  return res.status(200).json(await autorService.listar(req.query));
}

async function obter(req, res) {
  return res.status(200).json(await autorService.obterPorId(req.params.id));
}

async function criar(req, res) {
  return res.status(201).json(await autorService.criar(req.body));
}

async function atualizar(req, res) {
  return res.status(200).json(await autorService.atualizar(req.params.id, req.body));
}

async function remover(req, res) {
  await autorService.remover(req.params.id);
  return res.status(204).send();
}

module.exports = { listar, obter, criar, atualizar, remover };
