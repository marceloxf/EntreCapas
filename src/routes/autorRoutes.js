const express = require('express');
const autorController = require('../controllers/autorController');
const { autenticar, apenasAdmin } = require('../middlewares/auth');

const router = express.Router();

router.get('/', autorController.listar);
router.get('/:id', autorController.obter);
router.post('/', autenticar, apenasAdmin, autorController.criar);
router.put('/:id', autenticar, apenasAdmin, autorController.atualizar);
router.delete('/:id', autenticar, apenasAdmin, autorController.remover);

module.exports = router;
