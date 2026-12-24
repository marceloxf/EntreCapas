const express = require('express');
const livroController = require('../controllers/livroController');
const { autenticar, apenasAdmin } = require('../middlewares/auth');

const router = express.Router();

// Rotas específicas têm de vir antes de '/:id' para o Express não confundir o caminho.
router.get('/externo/pesquisa', livroController.pesquisarExterno);
router.post('/importar-isbn', autenticar, apenasAdmin, livroController.importarPorIsbn);

router.get('/', livroController.listar);
router.get('/:id', livroController.obter);
router.post('/', autenticar, apenasAdmin, livroController.criar);
router.put('/:id', autenticar, apenasAdmin, livroController.atualizar);
router.delete('/:id', autenticar, apenasAdmin, livroController.remover);

module.exports = router;
