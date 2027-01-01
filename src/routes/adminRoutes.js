const express = require('express');
const adminController = require('../controllers/adminController');
const { autenticar, apenasAdmin } = require('../middlewares/auth');

const router = express.Router();

// Todas as rotas de backoffice exigem login e perfil administrador
router.use(autenticar, apenasAdmin);

router.get('/resumo', adminController.resumo);
router.get('/utilizadores', adminController.listarUtilizadores);
router.patch('/utilizadores/:id/perfil', adminController.alterarPerfil);

module.exports = router;
