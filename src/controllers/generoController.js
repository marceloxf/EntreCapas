const generoService = require('../services/generoService');

async function listar(req, res, next) {
  try {
    const resultado = await generoService.listar();
    return res.status(200).json(resultado);
  } catch (erro) {
    return next(erro);
  }
}

async function obter(req, res, next) {
  try {
    const genero = await generoService.obterPorId(req.params.id);
    return res.status(200).json(genero);
  } catch (erro) {
    return next(erro);
  }
}

async function criar(req, res, next) {
  try {
    const genero = await generoService.criar(req.body);
    return res.status(201).json(genero);
  } catch (erro) {
    return next(erro);
  }
}

async function atualizar(req, res, next) {
  try {
    const genero = await generoService.atualizar(req.params.id, req.body);
    return res.status(200).json(genero);
  } catch (erro) {
    return next(erro);
  }
}

async function remover(req, res, next) {
  try {
    await generoService.remover(req.params.id);
    return res.status(204).send();
  } catch (erro) {
    return next(erro);
  }
}

module.exports = {
  listar,
  obter,
  criar,
  atualizar,
  remover,
};
