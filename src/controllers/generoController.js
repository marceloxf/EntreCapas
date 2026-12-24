const generoService = require('../services/generoService');

async function listar(req, res) {
  return res.status(200).json(await generoService.listar());
}

async function obter(req, res) {
  return res.status(200).json(await generoService.obterPorId(req.params.id));
}

async function criar(req, res) {
  return res.status(201).json(await generoService.criar(req.body));
}

async function atualizar(req, res) {
  return res.status(200).json(await generoService.atualizar(req.params.id, req.body));
}

async function remover(req, res) {
  await generoService.remover(req.params.id);
  return res.status(204).send();
}

module.exports = { listar, obter, criar, atualizar, remover };
