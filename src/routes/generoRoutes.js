const express = require('express');
const generoController = require('../controllers/generoController');
const { autenticar, apenasAdmin } = require('../middlewares/auth');

const router = express.Router();

router.get('/', generoController.listar);
router.get('/:id', generoController.obter);
router.post('/', autenticar, apenasAdmin, generoController.criar);
router.put('/:id', autenticar, apenasAdmin, generoController.atualizar);
router.delete('/:id', autenticar, apenasAdmin, generoController.remover);

module.exports = router;
