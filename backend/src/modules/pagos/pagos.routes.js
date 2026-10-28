const express = require('express');
const { z } = require('zod');
const env = require('../../config/env');
const { validar } = require('../../middlewares/validar');
const { autenticar, permitirRoles } = require('../../middlewares/auth');
const { ErrorHttp } = require('../../lib/errores');
const { registrarAuditoria } = require('../../lib/auditoria');
const { PASARELAS } = require('./pasarelas');
const servicio = require('./pagos.service');
const pedidos = require('../pedidos/pedidos.service');
const yape = require('./yape.service');

const router = express.Router();
const { izipay, simulador } = PASARELAS;

// IPN de Izipay (servidor a servidor). Configurar en el Back Office:
// Configuración → Reglas de notificaciones → URL de notificación al final del pago → https://<dominio>/api/pagos/izipay/ipn
router.post('/izipay/ipn', express.urlencoded({ extended: false, limit: '200kb' }), async (req, res) => {
  const answer = izipay.verificarIpn(req.body);
  if (!answer) {
    console.warn('IPN de Izipay con firma no válida desde', req.ip);
    await registrarAuditoria({ entidad: 'evento_pasarela', entidadId: 0, accion: 'IPN_FIRMA_INVALIDA', datos: { ip: req.ip } });
    return res.status(400).send('firma no valida');
  }
  await servicio.procesarResultado({ pasarela: izipay, answer, origen: 'IPN' });
  res.send('OK');
});

// Retorno del navegador: el formulario incrustado entrega kr-answer y kr-hash (firmado con la clave HMAC)
router.post(
  '/izipay/retorno',
  autenticar,
  validar(z.object({ krAnswer: z.string().min(2).max(100_000), krHash: z.string().min(10).max(200) })),
  async (req, res) => {
    const answer = izipay.verificarRetorno(req.body);
    if (!answer) throw new ErrorHttp(400, 'No pudimos verificar la respuesta del pago');
    const { pedidoId } = await servicio.procesarResultado({ pasarela: izipay, answer, origen: 'RETORNO' });
    const pedido = await pedidos.detalle(req.usuario, answer.orderDetails.orderId).catch(() => null);
    if (!pedido) throw new ErrorHttp(404, `Pedido ${pedidoId} no encontrado`);
    res.json(pedido);
  },
);

// Verificación de pagos Yape en caja (o por la administración)
const codigoPedido = (req) => {
  if (!/^NW-[A-Z0-9]{6}$/.test(req.params.codigo)) throw new ErrorHttp(404, 'Pedido no encontrado');
  return req.params.codigo;
};
router.get('/yape/pendientes', autenticar, permitirRoles('CAJERO'), async (_req, res) => {
  res.json(await yape.pendientes());
});
router.post('/yape/:codigo/confirmar', autenticar, permitirRoles('CAJERO'), async (req, res) => {
  res.json(await yape.confirmar(codigoPedido(req), req.usuario));
});
router.post(
  '/yape/:codigo/rechazar',
  autenticar,
  permitirRoles('CAJERO'),
  validar(z.object({ motivo: z.string().trim().min(3, 'Indica el motivo').max(160) })),
  async (req, res) => {
    res.json(await yape.rechazar(codigoPedido(req), req.body.motivo, req.usuario));
  },
);

// Simulador de pagos: solo cuando PASARELA=simulador y fuera de producción
if (env.pasarela === 'simulador' && env.nodeEnv !== 'production') {
  router.post('/simulador/:codigo', autenticar, validar(z.object({ aprobar: z.boolean() })), async (req, res) => {
    const pedido = await pedidos.buscarDelCliente(req.usuario, req.params.codigo);
    if (pedido.estado !== 'PENDIENTE_PAGO') throw new ErrorHttp(409, 'Este pedido ya no espera pago');
    const answer = simulador.respuestaSimulada({ pedido, aprobar: req.body.aprobar });
    await servicio.procesarResultado({ pasarela: simulador, answer, origen: 'SIMULADOR' });
    res.json(await pedidos.detalle(req.usuario, pedido.codigo));
  });
}

module.exports = router;
