const http = require('http');
const app = require('./app');
const config = require('./config/env');

// Usamos http.createServer para podermos ligar o Socket.IO ao mesmo servidor.
const server = http.createServer(app);

server.listen(config.port, () => {
  console.log(`Servidor EntreCapas a correr em ${config.appUrl}`);
});
