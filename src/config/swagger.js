const fs = require('fs');
const path = require('path');
const swaggerUi = require('swagger-ui-express');

// Lê o ficheiro docs/openapi.json e liga a página interativa em /api-docs
function configurarSwagger(app) {
  const caminhoFicheiro = path.join(__dirname, '..', '..', 'docs', 'openapi.json');
  const conteudo = fs.readFileSync(caminhoFicheiro, 'utf8');
  const especificacao = JSON.parse(conteudo);

  // Devolve o JSON bruto da documentação (útil para importar noutras ferramentas)
  app.get('/api-docs.json', function (req, res) {
    return res.status(200).json(especificacao);
  });

  // Interface web interativa do Swagger
  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(especificacao));
}

module.exports = {
  configurarSwagger,
};
