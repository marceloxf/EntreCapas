const express = require('express');
const estanteController = require('../controllers/estanteController');
const { autenticar } = require('../middlewares/auth');

const router = express.Router();

// Todas as rotas de estantes exigem utilizador autenticado
router.use(autenticar);

// Rotas específicas vêm antes de '/:id'
router.get('/estatisticas', estanteController.estatisticas);
router.get('/recomendacoes', estanteController.recomendacoes);

router.get('/', estanteController.listar);
router.post('/', estanteController.criar);
router.put('/:id', estanteController.renomear);
router.delete('/:id', estanteController.remover);
router.post('/:id/livros', estanteController.adicionarLivro);
router.delete('/:id/livros/:idLivro', estanteController.removerLivro);

module.exports = router;
