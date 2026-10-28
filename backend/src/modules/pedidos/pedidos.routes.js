const { Router } = require('express');
const { z } = require('zod');
const { validar } = require('../../middlewares/validar');
const { autenticar, permitirRoles } = require('../../middlewares/auth');
const { ErrorHttp } = require('../../lib/errores');
const servicio = require('./pedidos.service');
const yape = require('../pagos/yape.service');

const router = Router();
const FECHA = /^\d{4}-\d{2}-\d{2}$/;

const esquemaComprobante = z.discriminatedUnion('tipo', [
  z.object({
    tipo: z.literal('BOLETA'),
    docTipo: z.enum(['DNI', 'CE']).optional(),
    docNumero: z.string().trim().regex(/^\d{8,12}$/, 'Documento de 8 a 12 dígitos').optional(),
    nombre: z.string().trim().max(160).optional(),
  }),
  z.object({
    tipo: z.literal('FACTURA'),
    ruc: z.string().trim().regex(/^(10|20)\d{9}$/, 'RUC de 11 dígitos que empiece con 10 o 20'),
    razonSocial: z.string().trim().min(3, 'Ingresa la razón social').max(200),
    direccion: z.string().trim().max(200).optional(),
  }),
]);

const esquemaPedido = z.object({
  fecha: z.string().regex(FECHA, 'Fecha no válida'),
  hora: z.string().regex(/^\d{2}:\d{2}$/, 'Hora no válida'),
  items: z
    .array(
      z.object({
        productoId: z.number().int().positive(),
        cantidad: z.number().int().min(1, 'Cantidad mínima 1').max(50, 'Máximo 50 por producto'),
        corte: z.enum(['BORDE', 'CENTRO', 'ESQUINA', 'MAS_DORADO']).nullish(),
        nota: z.string().trim().max(160).nullish(),
      }),
    )
    .min(1, 'Tu carrito está vacío')
    .max(20),
  comprobante: esquemaComprobante.optional(),
  nota: z.string().trim().max(255).nullish(),
  aceptaTerminos: z.literal(true, { error: 'Debes aceptar los términos y condiciones' }),
});

const codigo = (req) => {
  if (!/^NW-[A-Z0-9]{6}$/.test(req.params.codigo)) throw new ErrorHttp(404, 'Pedido no encontrado');
  return req.params.codigo;
};

// Público: horarios de recojo para una fecha
router.get('/horarios', async (req, res) => {
  if (!FECHA.test(req.query.fecha ?? '')) throw new ErrorHttp(400, 'Fecha no válida (AAAA-MM-DD)');
  res.json(await servicio.horarios(req.query.fecha));
});

router.use(autenticar);

router.post('/', permitirRoles('CLIENTE'), validar(esquemaPedido), async (req, res) => {
  res.status(201).json(await servicio.crearPedidoWeb(req.usuario, req.body));
});

router.get('/mios', async (req, res) => {
  res.json(await servicio.listarMios(req.usuario));
});

router.get('/:codigo', async (req, res) => {
  res.json(await servicio.detalle(req.usuario, codigo(req)));
});

router.post('/:codigo/pago', async (req, res) => {
  res.json(await servicio.reintentarPago(req.usuario, codigo(req)));
});

// Pago con Yape: el cliente reporta su número de operación para que la caja lo verifique
router.post(
  '/:codigo/yape',
  permitirRoles('CLIENTE'),
  validar(
    z.object({
      operacion: z.string().trim().regex(/^\d{4,20}$/, 'El número de operación solo tiene números (míralo en el detalle del pago en Yape)'),
      pagador: z.string().trim().min(3, 'Escribe el nombre de la cuenta Yape con la que pagaste').max(80),
    }),
  ),
  async (req, res) => {
    res.json(await yape.reportar(req.usuario, codigo(req), req.body));
  },
);

router.post('/:codigo/cancelar', async (req, res) => {
  res.json(await servicio.cancelar(req.usuario, codigo(req)));
});

module.exports = router;
