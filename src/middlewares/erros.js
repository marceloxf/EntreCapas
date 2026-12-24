// Cria um erro com código HTTP para o middleware global tratar.
function criarErro(status, mensagem, detalhes) {
  const erro = new Error(mensagem);
  erro.status = status;
  if (detalhes) erro.detalhes = detalhes;
  return erro;
}

// Middleware para qualquer rota da API que não exista.
function rotaNaoEncontrada(req, res) {
  return res.status(404).json({
    erro: 'Rota não encontrada.',
  });
}

// Middleware global para devolver erros num formato JSON consistente.
// eslint-disable-next-line no-unused-vars
function tratarErros(err, req, res, next) {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({
      erro: 'JSON inválido no corpo do pedido.',
    });
  }

  const status = err.status || 500;
  const resposta = {
    erro: err.message || 'Erro interno do servidor.',
  };

  if (err.detalhes) {
    resposta.detalhes = err.detalhes;
  }

  // Só mostramos o erro completo na consola quando é um erro inesperado (500).
  if (status >= 500) {
    console.error('[ERRO]', err);
  }

  return res.status(status).json(resposta);
}

module.exports = {
  criarErro,
  rotaNaoEncontrada,
  tratarErros,
};
