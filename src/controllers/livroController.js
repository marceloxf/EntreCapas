const livroService = require('../services/livroService');
const openLibraryService = require('../services/openLibraryService');

async function listar(req, res, next) {
  try {
    const resultado = await livroService.listar(req.query);
    return res.status(200).json(resultado);
  } catch (erro) {
    return next(erro);
  }
}

async function obter(req, res, next) {
  try {
    const livro = await livroService.obterPorId(req.params.id);
    return res.status(200).json(livro);
  } catch (erro) {
    return next(erro);
  }
}

async function criar(req, res, next) {
  try {
    const livro = await livroService.criar(req.body);
    return res.status(201).json(livro);
  } catch (erro) {
    return next(erro);
  }
}

async function atualizar(req, res, next) {
  try {
    const livro = await livroService.atualizar(req.params.id, req.body);
    return res.status(200).json(livro);
  } catch (erro) {
    return next(erro);
  }
}

async function remover(req, res, next) {
  try {
    await livroService.remover(req.params.id);
    return res.status(204).send();
  } catch (erro) {
    return next(erro);
  }
}

async function pesquisarExterno(req, res, next) {
  try {
    const resultado = await openLibraryService.pesquisarExterno(req.query);
    return res.status(200).json(resultado);
  } catch (erro) {
    return next(erro);
  }
}

async function importarPorIsbn(req, res, next) {
  try {
    let isbn = null;
    if (req.body) {
      isbn = req.body.isbn;
    }
    const livro = await openLibraryService.importarPorIsbn(isbn);
    return res.status(201).json(livro);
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
  pesquisarExterno,
  importarPorIsbn,
};
