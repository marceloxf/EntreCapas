const autorService = require('../services/autorService');

async function listar(req, res, next) {
  try {
    const resultado = await autorService.listar(req.query);
    return res.status(200).json(resultado);
  } catch (erro) {
    return next(erro);
  }
}

async function obter(req, res, next) {
  try {
    const autor = await autorService.obterPorId(req.params.id);
    return res.status(200).json(autor);
  } catch (erro) {
    return next(erro);
  }
}

async function criar(req, res, next) {
  try {
    const autor = await autorService.criar(req.body);
    return res.status(201).json(autor);
  } catch (erro) {
    return next(erro);
  }
}

async function atualizar(req, res, next) {
  try {
    const autor = await autorService.atualizar(req.params.id, req.body);
    return res.status(200).json(autor);
  } catch (erro) {
    return next(erro);
  }
}

async function remover(req, res, next) {
  try {
    await autorService.remover(req.params.id);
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
