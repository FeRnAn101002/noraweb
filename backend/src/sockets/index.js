const { Server } = require('socket.io');
const env = require('../config/env');
const { verificarToken } = require('../middlewares/auth');

// Salas por rol: el personal recibe solo los eventos de su área.
// Eventos previstos en el SAD: "stock:actualizado", "comanda:nueva", "pedido:listo".
const SALA_POR_ROL = { MOZO: 'salon', CAJERO: 'caja', COCINA: 'cocina', ADMIN: 'admin' };

let io = null;

function iniciarSockets(httpServer) {
  io = new Server(httpServer, { cors: { origin: env.corsOrigin } });

  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token) return next(); // clientes anónimos: solo reciben el stock público
    try {
      const payload = verificarToken(token);
      socket.data.usuario = { id: Number(payload.sub), rol: payload.rol };
      next();
    } catch {
      next(new Error('Token no válido'));
    }
  });

  io.on('connection', (socket) => {
    socket.join('publico');
    // Sala propia: el cliente se entera al instante cuando la caja confirma su pago
    if (socket.data.usuario) socket.join(`usuario:${socket.data.usuario.id}`);
    const rol = socket.data.usuario?.rol;
    if (SALA_POR_ROL[rol]) socket.join(SALA_POR_ROL[rol]);
    if (rol === 'ADMIN') Object.values(SALA_POR_ROL).forEach((sala) => socket.join(sala));
  });

  return io;
}

function emitir(sala, evento, datos) {
  if (io) io.to(sala).emit(evento, datos);
}

module.exports = { iniciarSockets, emitir };
