const express = require('express');
const criticaController = require('../controllers/criticaController');
const { autenticar } = require('../middlewares/auth');

const router = express.Router();

// Rotas específicas vêm antes de '/:id'
router.get('/livro/:idLivro', criticaController.listarPorLivro);
router.get('/', criticaController.listar);
router.post('/', autenticar, criticaController.criar);
router.put('/:id', autenticar, criticaController.atualizar);
router.delete('/:id', autenticar, criticaController.remover);

module.exports = router;
