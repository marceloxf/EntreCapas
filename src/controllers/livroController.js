const livroService = require('../services/livroService');
const openLibraryService = require('../services/openLibraryService');

async function listar(req, res) {
  return res.status(200).json(await livroService.listar(req.query));
}

async function obter(req, res) {
  return res.status(200).json(await livroService.obterPorId(req.params.id));
}

async function criar(req, res) {
  return res.status(201).json(await livroService.criar(req.body));
}

async function atualizar(req, res) {
  return res.status(200).json(await livroService.atualizar(req.params.id, req.body));
}

async function remover(req, res) {
  await livroService.remover(req.params.id);
  return res.status(204).send();
}

async function pesquisarExterno(req, res) {
  return res.status(200).json(await openLibraryService.pesquisarExterno(req.query));
}

async function importarPorIsbn(req, res) {
  const isbn = req.body && req.body.isbn;
  return res.status(201).json(await openLibraryService.importarPorIsbn(isbn));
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
