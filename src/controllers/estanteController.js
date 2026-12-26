const estanteService = require('../services/estanteService');

async function listar(req, res, next) {
  try {
    const resultado = await estanteService.listarDoUtilizador(req.utilizador.id);
    return res.status(200).json(resultado);
  } catch (erro) {
    return next(erro);
  }
}

async function criar(req, res, next) {
  try {
    const resultado = await estanteService.criarPersonalizada(req.utilizador.id, req.body);
    return res.status(201).json(resultado);
  } catch (erro) {
    return next(erro);
  }
}

async function renomear(req, res, next) {
  try {
    const resultado = await estanteService.renomear(req.params.id, req.utilizador.id, req.body);
    return res.status(200).json(resultado);
  } catch (erro) {
    return next(erro);
  }
}

async function remover(req, res, next) {
  try {
    await estanteService.remover(req.params.id, req.utilizador.id);
    return res.status(204).send();
  } catch (erro) {
    return next(erro);
  }
}

async function adicionarLivro(req, res, next) {
  try {
    const resultado = await estanteService.adicionarLivro(req.params.id, req.utilizador.id, req.body);
    return res.status(201).json(resultado);
  } catch (erro) {
    return next(erro);
  }
}

async function removerLivro(req, res, next) {
  try {
    await estanteService.removerLivro(req.params.id, req.params.idLivro, req.utilizador.id);
    return res.status(204).send();
  } catch (erro) {
    return next(erro);
  }
}

async function estatisticas(req, res, next) {
  try {
    const resultado = await estanteService.obterEstatisticas(req.utilizador.id);
    return res.status(200).json(resultado);
  } catch (erro) {
    return next(erro);
  }
}

async function recomendacoes(req, res, next) {
  try {
    const resultado = await estanteService.obterRecomendacoes(req.utilizador.id);
    return res.status(200).json(resultado);
  } catch (erro) {
    return next(erro);
  }
}

module.exports = {
  listar,
  criar,
  renomear,
  remover,
  adicionarLivro,
  removerLivro,
  estatisticas,
  recomendacoes,
};
