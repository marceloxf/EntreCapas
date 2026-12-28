const http = require('http');
const app = require('./app');
const config = require('./config/env');
const { configurarSockets } = require('./sockets/clubeSocket');

// Criamos o servidor HTTP e ligamos o Socket.IO no mesmo porto da API
const server = http.createServer(app);
configurarSockets(server, app);

server.listen(config.port, function () {
  console.log('Servidor EntreCapas a correr em ' + config.appUrl);
});
