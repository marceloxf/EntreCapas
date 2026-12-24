const { criarErro } = require('../middlewares/erros');

function lerId(valor, nome = 'ID') {
  const num = Number(valor);
  if (!Number.isInteger(num) || num <= 0) {
    throw criarErro(400, `${nome} inválido.`);
  }
  return num;
}

function lerPaginacao(query = {}) {
  const pageRaw = query.page === undefined ? 1 : Number(query.page);
  const limitRaw = query.limit === undefined ? 12 : Number(query.limit);
  const page = Number.isInteger(pageRaw) && pageRaw >= 1 ? pageRaw : 1;
  const limit = Number.isInteger(limitRaw) && limitRaw >= 1 ? Math.min(limitRaw, 50) : 12;

  return { page, limit, offset: (page - 1) * limit };
}

function formatarPaginacao(total, page, limit) {
  return {
    pagina: page,
    limite: limit,
    total: Number(total),
    total_paginas: Math.ceil(Number(total) / limit) || 1,
  };
}

module.exports = { lerId, lerPaginacao, formatarPaginacao };
