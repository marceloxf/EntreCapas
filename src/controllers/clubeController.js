const clubeService = require('../services/clubeService');

async function listar(req, res, next) {
  try {
    const resultado = await clubeService.listar(req.query);
    return res.status(200).json(resultado);
  } catch (erro) {
    return next(erro);
  }
}

async function obter(req, res, next) {
  try {
    const clube = await clubeService.obterPorId(req.params.id);
    return res.status(200).json(clube);
  } catch (erro) {
    return next(erro);
  }
}

async function criar(req, res, next) {
  try {
    const clube = await clubeService.criar(req.utilizador.id, req.body);
    return res.status(201).json(clube);
  } catch (erro) {
    return next(erro);
  }
}

async function atualizar(req, res, next) {
  try {
    const clube = await clubeService.atualizar(req.params.id, req.utilizador, req.body);
    return res.status(200).json(clube);
  } catch (erro) {
    return next(erro);
  }
}

async function definirLivroAtual(req, res, next) {
  try {
    const clube = await clubeService.definirLivroAtual(req.params.id, req.utilizador, req.body);
    return res.status(200).json(clube);
  } catch (erro) {
    return next(erro);
  }
}

async function remover(req, res, next) {
  try {
    await clubeService.remover(req.params.id, req.utilizador);
    return res.status(204).send();
  } catch (erro) {
    return next(erro);
  }
}

async function aderir(req, res, next) {
  try {
    const resultado = await clubeService.aderir(req.params.id, req.utilizador.id);
    return res.status(201).json(resultado);
  } catch (erro) {
    return next(erro);
  }
}

async function sair(req, res, next) {
  try {
    await clubeService.sair(req.params.id, req.utilizador.id);
    return res.status(204).send();
  } catch (erro) {
    return next(erro);
  }
}

async function listarSessoes(req, res, next) {
  try {
    const resultado = await clubeService.listarSessoes(req.params.id);
    return res.status(200).json(resultado);
  } catch (erro) {
    return next(erro);
  }
}

async function criarSessao(req, res, next) {
  try {
    const sessao = await clubeService.criarSessao(req.params.id, req.utilizador, req.body);
    return res.status(201).json(sessao);
  } catch (erro) {
    return next(erro);
  }
}

async function atualizarSessao(req, res, next) {
  try {
    const sessao = await clubeService.atualizarSessao(
      req.params.id,
      req.params.idSessao,
      req.utilizador,
      req.body
    );
    return res.status(200).json(sessao);
  } catch (erro) {
    return next(erro);
  }
}

async function removerSessao(req, res, next) {
  try {
    await clubeService.removerSessao(req.params.id, req.params.idSessao, req.utilizador);
    return res.status(204).send();
  } catch (erro) {
    return next(erro);
  }
}

async function listarMensagens(req, res, next) {
  try {
    const resultado = await clubeService.listarMensagens(req.params.id, req.utilizador, req.query);
    return res.status(200).json(resultado);
  } catch (erro) {
    return next(erro);
  }
}

async function criarMensagem(req, res, next) {
  try {
    const mensagem = await clubeService.criarMensagem(req.params.id, req.utilizador.id, req.body);
    return res.status(201).json(mensagem);
  } catch (erro) {
    return next(erro);
  }
}

module.exports = {
  listar,
  obter,
  criar,
  atualizar,
  definirLivroAtual,
  remover,
  aderir,
  sair,
  listarSessoes,
  criarSessao,
  atualizarSessao,
  removerSessao,
  listarMensagens,
  criarMensagem,
};
