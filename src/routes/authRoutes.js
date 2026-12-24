const express = require('express');
const authController = require('../controllers/authController');
const { autenticar } = require('../middlewares/auth');

const router = express.Router();

router.post('/registo', authController.registar);
router.post('/login', authController.login);
router.get('/me', autenticar, authController.me);
router.get('/google', authController.iniciarGoogle);
router.get('/google/callback', authController.callbackGoogle);

module.exports = router;
