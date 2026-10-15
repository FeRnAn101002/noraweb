import { io } from 'socket.io-client';
import { sesion } from './api';

// Conexión única en tiempo real (stock, comandas, avisos de "listo")
let socket = null;

export function obtenerSocket() {
  if (!socket) {
    socket = io({ auth: (cb) => cb({ token: sesion.token() }) });
  }
  return socket;
}

export function reconectarSocket() {
  if (socket) {
    socket.disconnect();
    socket.connect();
  }
}
