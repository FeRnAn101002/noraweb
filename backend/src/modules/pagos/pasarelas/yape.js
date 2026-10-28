// Yape al número del negocio, sin pasarela ni comisión. El cliente yapea con el QR o el número y
// reporta su n.° de operación; la caja lo confirma mirando la app de Yape (yape.service.js).
// Implementa la misma interfaz que los demás adaptadores (IPasarelaPago del SAD).
const { ErrorHttp } = require('../../../lib/errores');
const { obtenerYape } = require('../yape.config');

module.exports = {
  nombre: 'yape',
  metodo: 'YAPE',

  async crearSesion({ pedido }) {
    const yape = await obtenerYape();
    if (!yape.numero) throw new ErrorHttp(503, 'El pago con Yape aún no está configurado. Inténtalo más tarde');
    return { proveedor: 'yape', monto: Number(pedido.total), numero: yape.numero, titular: yape.titular, qrUrl: yape.qrUrl };
  },

  // No hay respuestas firmadas: la confirmación la da una persona de caja
  verificarRetorno: () => null,
  verificarIpn: () => null,

  async reembolsar() {
    // Yape no permite devolver por sistema: se devuelve a mano desde la app del negocio
    throw new Error('La devolución de un pago Yape se hace manualmente desde la app');
  },
};
