// Pasarela simulada para desarrollo y pruebas, mientras no hay credenciales sandbox de Izipay.
// Implementa la misma interfaz que el adaptador de Izipay (IPasarelaPago del SAD).
const { randomUUID } = require('node:crypto');

module.exports = {
  nombre: 'simulador',
  configurada: () => true,

  async crearSesion({ pedido }) {
    return { proveedor: 'simulador', monto: Number(pedido.total) };
  },

  // El simulador no firma respuestas: su endpoint solo existe fuera de producción y exige sesión
  verificarRetorno: () => null,
  verificarIpn: () => null,

  // Construye una respuesta con la misma forma que la de Izipay
  respuestaSimulada({ pedido, aprobar }) {
    return {
      orderStatus: aprobar ? 'PAID' : 'UNPAID',
      orderDetails: { orderId: pedido.codigo, orderTotalAmount: Math.round(Number(pedido.total) * 100) },
      transactions: [{ uuid: `SIM-${randomUUID()}`, paymentMethodType: 'SIMULADO', detailedStatus: aprobar ? 'AUTHORISED' : 'REFUSED' }],
    };
  },

  interpretar(answer) {
    const transaccion = answer?.transactions?.[0] ?? {};
    return {
      codigoPedido: answer?.orderDetails?.orderId,
      aprobado: answer?.orderStatus === 'PAID',
      montoCentimos: Number(answer?.orderDetails?.orderTotalAmount ?? 0),
      transaccionId: transaccion.uuid ?? null,
      detalle: `${transaccion.paymentMethodType ?? ''} ${transaccion.detailedStatus ?? ''}`.trim(),
    };
  },

  async reembolsar() {
    // Sin efecto: en el simulador el reembolso siempre se acepta
  },
};
