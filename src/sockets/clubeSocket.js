const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const config = require('../config/env');
const clubeService = require('../services/clubeService');

// Lista em memória dos utilizadores online em cada clube:
// Exemplo: { "1": [{ socketId: "abc", id_utilizador: 2, nome: "Mariana" }] }
const onlinePorClube = {};

function nomeSala(idClube) {
  return 'clube:' + idClube;
}

// Devolve uma lista sem repetidos dos utilizadores online numa sala de clube
function obterListaOnline(idClube) {
  const registos = onlinePorClube[idClube];
  if (!registos) {
    return [];
  }

  const unicos = [];
  const idsJaAdicionados = [];

  for (let i = 0; i < registos.length; i++) {
    const item = registos[i];
    if (!idsJaAdicionados.includes(item.id_utilizador)) {
      idsJaAdicionados.push(item.id_utilizador);
      unicos.push({
        id_utilizador: item.id_utilizador,
        nome: item.nome,
      });
    }
  }

  return unicos;
}

function adicionarOnline(idClube, socketId, utilizador) {
  if (!onlinePorClube[idClube]) {
    onlinePorClube[idClube] = [];
  }

  const lista = onlinePorClube[idClube];
  for (let i = 0; i < lista.length; i++) {
    if (lista[i].socketId === socketId) {
      return;
    }
  }

  lista.push({
    socketId: socketId,
    id_utilizador: utilizador.id,
    nome: utilizador.nome,
  });
}

function removerOnlineDeClube(io, idClube, socketId) {
  const lista = onlinePorClube[idClube];
  if (!lista) {
    return;
  }

  const novaLista = [];
  let removeu = false;

  for (let i = 0; i < lista.length; i++) {
    if (lista[i].socketId === socketId) {
      removeu = true;
    } else {
      novaLista.push(lista[i]);
    }
  }

  onlinePorClube[idClube] = novaLista;

  if (removeu) {
    io.to(nomeSala(idClube)).emit('clube:online', {
      id_clube: Number(idClube),
      utilizadores: obterListaOnline(idClube),
    });
  }
}

function removerOnlineDeTodos(io, socketId) {
  const clubes = Object.keys(onlinePorClube);
  for (let i = 0; i < clubes.length; i++) {
    removerOnlineDeClube(io, clubes[i], socketId);
  }
}

// Helper usado pelos controllers REST para avisar o clube em tempo real
function emitirNotificacaoClube(app, idClube, tipo, mensagem, dados) {
  const io = app.get('io');
  if (!io) {
    return;
  }

  let dadosExtra = null;
  if (dados) {
    dadosExtra = dados;
  }

  io.to(nomeSala(idClube)).emit('clube:notificacao', {
    id_clube: Number(idClube),
    tipo: tipo,
    mensagem: mensagem,
    dados: dadosExtra,
    data: new Date().toISOString(),
  });
}

// Responde ao callback do cliente quando existir
function responderCallback(callback, resposta) {
  if (typeof callback === 'function') {
    callback(resposta);
  }
}

// Configura o Socket.IO no servidor HTTP e valida o JWT antes de aceitar ligações
function configurarSockets(server, app) {
  const io = new Server(server, {
    cors: { origin: '*' },
  });

  // Guardamos o io na app para os controllers poderem emitir notificações
  app.set('io', io);

  // Middleware de autenticação JWT para WebSockets
  io.use(function (socket, next) {
    let token = null;

    if (socket.handshake.auth && socket.handshake.auth.token) {
      token = socket.handshake.auth.token;
    } else if (socket.handshake.headers && socket.handshake.headers.authorization) {
      const header = socket.handshake.headers.authorization;
      if (header.startsWith('Bearer ')) {
        token = header.slice(7);
      }
    }

    if (!token) {
      return next(new Error('Token de autenticação em falta.'));
    }

    try {
      const payload = jwt.verify(token, config.jwt.secret);
      socket.utilizador = {
        id: payload.id,
        nome: payload.nome,
        email: payload.email,
        perfil: payload.perfil,
      };
      return next();
    } catch (erro) {
      return next(new Error('Token inválido ou expirado.'));
    }
  });

  io.on('connection', function (socket) {
    // 1. Entrar na sala de um clube
    socket.on('clube:entrar', async function (dados, callback) {
      try {
        if (!dados) {
          dados = {};
        }

        const idClube = Number(dados.id_clube);
        if (!Number.isInteger(idClube) || idClube <= 0) {
          const erro = 'ID do clube inválido.';
          socket.emit('clube:erro', { erro: erro });
          return responderCallback(callback, { ok: false, erro: erro });
        }

        const membro = await clubeService.obterMembro(idClube, socket.utilizador.id);
        if (!membro && socket.utilizador.perfil !== 'administrador') {
          const erro = 'Tens de aderir ao clube para entrar no chat.';
          socket.emit('clube:erro', { erro: erro });
          return responderCallback(callback, { ok: false, erro: erro });
        }

        socket.join(nomeSala(idClube));
        adicionarOnline(idClube, socket.id, socket.utilizador);

        const utilizadores = obterListaOnline(idClube);
        io.to(nomeSala(idClube)).emit('clube:online', {
          id_clube: idClube,
          utilizadores: utilizadores,
        });

        return responderCallback(callback, {
          ok: true,
          id_clube: idClube,
          utilizadores: utilizadores,
        });
      } catch (erro) {
        socket.emit('clube:erro', { erro: 'Não foi possível entrar no clube.' });
        return responderCallback(callback, { ok: false, erro: erro.message });
      }
    });

    // 2. Sair da sala de um clube
    socket.on('clube:sair', function (dados) {
      if (!dados) {
        dados = {};
      }
      const idClube = Number(dados.id_clube);
      if (!Number.isInteger(idClube) || idClube <= 0) {
        return;
      }

      socket.leave(nomeSala(idClube));
      removerOnlineDeClube(io, idClube, socket.id);
    });

    // 3. Enviar mensagem em tempo real (grava na base de dados e envia para todos na sala)
    socket.on('clube:mensagem', async function (dados, callback) {
      try {
        if (!dados) {
          dados = {};
        }

        const idClube = Number(dados.id_clube);
        const mensagem = await clubeService.criarMensagem(idClube, socket.utilizador.id, {
          conteudo: dados.conteudo,
        });

        io.to(nomeSala(idClube)).emit('clube:mensagem', mensagem);
        return responderCallback(callback, { ok: true, mensagem: mensagem });
      } catch (erro) {
        socket.emit('clube:erro', { erro: erro.message });
        return responderCallback(callback, { ok: false, erro: erro.message });
      }
    });

    // 4. Avisar os outros membros que alguém está a escrever
    socket.on('clube:escrever', function (dados) {
      if (!dados) {
        dados = {};
      }
      const idClube = Number(dados.id_clube);
      if (!Number.isInteger(idClube) || idClube <= 0) {
        return;
      }

      socket.to(nomeSala(idClube)).emit('clube:escrever', {
        id_clube: idClube,
        id_utilizador: socket.utilizador.id,
        nome: socket.utilizador.nome,
        a_escrever: Boolean(dados.a_escrever),
      });
    });

    // 5. Quando fecha o separador ou perde ligação, sai da lista de online
    socket.on('disconnect', function () {
      removerOnlineDeTodos(io, socket.id);
    });
  });

  return io;
}

module.exports = {
  configurarSockets,
  emitirNotificacaoClube,
};
