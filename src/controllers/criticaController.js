const criticaService = require('../services/criticaService');

async function listar(req, res, next) {
  try {
    const resultado = await criticaService.listar(req.query);
    return res.status(200).json(resultado);
  } catch (erro) {
    return next(erro);
  }
}

async function listarPorLivro(req, res, next) {
  try {
    const resultado = await criticaService.listarPorLivro(req.params.idLivro, req.query);
    return res.status(200).json(resultado);
  } catch (erro) {
    return next(erro);
  }
}

async function criar(req, res, next) {
  try {
    const resultado = await criticaService.criar(req.utilizador.id, req.body);
    return res.status(201).json(resultado);
  } catch (erro) {
    return next(erro);
  }
}

async function atualizar(req, res, next) {
  try {
    const resultado = await criticaService.atualizar(req.params.id, req.utilizador, req.body);
    return res.status(200).json(resultado);
  } catch (erro) {
    return next(erro);
  }
}

async function remover(req, res, next) {
  try {
    await criticaService.remover(req.params.id, req.utilizador);
    return res.status(204).send();
  } catch (erro) {
    return next(erro);
  }
}

module.exports = {
  listar,
  listarPorLivro,
  criar,
  atualizar,
  remover,
};
