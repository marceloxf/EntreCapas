// Cria um objeto de erro com o código HTTP (ex.: 400, 401, 403, 404, 409)
function criarErro(status, mensagem, detalhes) {
  const erro = new Error(mensagem);
  erro.status = status;

  if (detalhes) {
    erro.detalhes = detalhes;
  }

  return erro;
}

// Middleware chamado quando uma rota em /api não existe
function rotaNaoEncontrada(req, res) {
  return res.status(404).json({
    erro: 'Rota não encontrada.',
  });
}

// Middleware global para devolver qualquer erro em formato JSON
function tratarErros(err, req, res, next) {
  // Se o cliente enviar JSON mal escrito no body
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({
      erro: 'JSON inválido no corpo do pedido.',
    });
  }

  let status = 500;
  if (err.status) {
    status = err.status;
  }

  let mensagem = 'Erro interno do servidor.';
  if (err.message) {
    mensagem = err.message;
  }

  const resposta = { erro: mensagem };

  if (err.detalhes) {
    resposta.detalhes = err.detalhes;
  }

  // Só imprimimos o erro completo na consola para erros inesperados (500)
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
