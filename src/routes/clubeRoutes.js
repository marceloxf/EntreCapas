const express = require('express');
const clubeController = require('../controllers/clubeController');
const { autenticar } = require('../middlewares/auth');

const router = express.Router();

// Clubes
router.get('/', clubeController.listar);
router.get('/:id', clubeController.obter);
router.post('/', autenticar, clubeController.criar);
router.put('/:id', autenticar, clubeController.atualizar);
router.patch('/:id/livro', autenticar, clubeController.definirLivroAtual);
router.delete('/:id', autenticar, clubeController.remover);

// Membros
router.post('/:id/aderir', autenticar, clubeController.aderir);
router.delete('/:id/sair', autenticar, clubeController.sair);

// Sessões de leitura
router.get('/:id/sessoes', clubeController.listarSessoes);
router.post('/:id/sessoes', autenticar, clubeController.criarSessao);
router.put('/:id/sessoes/:idSessao', autenticar, clubeController.atualizarSessao);
router.delete('/:id/sessoes/:idSessao', autenticar, clubeController.removerSessao);

// Mensagens do chat do clube
router.get('/:id/mensagens', autenticar, clubeController.listarMensagens);
router.post('/:id/mensagens', autenticar, clubeController.criarMensagem);

module.exports = router;
