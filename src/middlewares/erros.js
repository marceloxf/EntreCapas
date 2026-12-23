// Middleware para qualquer rota da API que não exista.
function rotaNaoEncontrada(req, res) {
  return res.status(404).json({
    erro: 'Rota não encontrada.',
  });
}

// Middleware global para devolver erros num formato JSON consistente.
// eslint-disable-next-line no-unused-vars
function tratarErros(err, req, res, next) {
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
  rotaNaoEncontrada,
  tratarErros,
};
