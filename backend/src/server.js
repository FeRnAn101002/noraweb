const http = require('node:http');
const env = require('./config/env');
const app = require('./app');
const prisma = require('./lib/prisma');
const { iniciarSockets } = require('./sockets');

const server = http.createServer(app);
iniciarSockets(server);

server.listen(env.port, () => {
  console.log(`NoraWeb API escuchando en http://localhost:${env.port} (${env.nodeEnv})`);
});

async function apagar(senal) {
  console.log(`${senal} recibido, cerrando…`);
  server.close();
  await prisma.$disconnect();
  process.exit(0);
}

process.on('SIGINT', () => apagar('SIGINT'));
process.on('SIGTERM', () => apagar('SIGTERM'));
