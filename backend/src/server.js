const http = require('node:http');
const env = require('./config/env');
const app = require('./app');
const prisma = require('./lib/prisma');
const { iniciarSockets } = require('./sockets');
const { liberarReservasVencidas } = require('./modules/pedidos/pedidos.service');

const server = http.createServer(app);
iniciarSockets(server);

server.listen(env.port, () => {
  console.log(`NoraWeb API escuchando en http://localhost:${env.port} (${env.nodeEnv}, pasarela: ${env.pasarela})`);
});

// RN06: cada minuto se liberan las reservas de pedidos web que no se pagaron a tiempo
const tareaReservas = setInterval(() => {
  liberarReservasVencidas()
    .then((n) => n && console.log(`Reservas vencidas liberadas: ${n}`))
    .catch((e) => console.error('Error al liberar reservas vencidas', e));
}, 60_000);

async function apagar(senal) {
  console.log(`${senal} recibido, cerrando…`);
  clearInterval(tareaReservas);
  server.close();
  await prisma.$disconnect();
  process.exit(0);
}

process.on('SIGINT', () => apagar('SIGINT'));
process.on('SIGTERM', () => apagar('SIGTERM'));
