const { criarErro } = require('../middlewares/erros');

// Converte um parâmetro para número inteiro positivo (ex.: id de livro ou autor)
function lerId(valor, nome) {
  let nomeCampo = 'ID';
  if (nome) {
    nomeCampo = nome;
  }

  const numero = Number(valor);
  if (!Number.isInteger(numero) || numero <= 0) {
    throw criarErro(400, nomeCampo + ' inválido.');
  }

  return numero;
}

// Lê os parâmetros ?page= e ?limit= da query string
function lerPaginacao(query) {
  let parametros = query;
  if (!parametros) {
    parametros = {};
  }

  let page = 1;
  if (parametros.page !== undefined) {
    const pageNumero = Number(parametros.page);
    if (Number.isInteger(pageNumero) && pageNumero >= 1) {
      page = pageNumero;
    }
  }

  let limit = 12;
  if (parametros.limit !== undefined) {
    const limitNumero = Number(parametros.limit);
    if (Number.isInteger(limitNumero) && limitNumero >= 1) {
      limit = limitNumero;
    }
  }

  // Não deixamos pedir mais de 50 registos por página
  if (limit > 50) {
    limit = 50;
  }

  const offset = (page - 1) * limit;

  return {
    page: page,
    limit: limit,
    offset: offset,
  };
}

// Monta o objeto de paginação devolvido nas listagens da API
function formatarPaginacao(total, page, limit) {
  const totalNumero = Number(total);
  let totalPaginas = Math.ceil(totalNumero / limit);

  if (totalPaginas < 1) {
    totalPaginas = 1;
  }

  return {
    pagina: page,
    limite: limit,
    total: totalNumero,
    total_paginas: totalPaginas,
  };
}

module.exports = {
  lerId,
  lerPaginacao,
  formatarPaginacao,
};
