const { Router } = require('express');
const { z } = require('zod');
const { validar } = require('../../middlewares/validar');
const { autenticar, permitirRoles } = require('../../middlewares/auth');
const { ErrorHttp } = require('../../lib/errores');
const sesion = require('./sesion.service');
const cobros = require('./cobros.service');
const recojos = require('./recojos.service');

const router = Router();
router.use(autenticar, permitirRoles('CAJERO'));

const dinero = z.number({ error: 'Ingresa un monto' }).min(0).max(100_000).multipleOf(0.01, 'Máximo 2 decimales');
const codigo = (req) => {
  if (!/^NW-[A-Z0-9]{6}$/.test(req.params.codigo)) throw new ErrorHttp(404, 'Pedido no encontrado');
  return req.params.codigo;
};

const esquemaComprobante = z
  .object({
    tipo: z.enum(['NOTA_VENTA', 'BOLETA', 'FACTURA']).default('NOTA_VENTA'),
    docTipo: z.enum(['NINGUNO', 'DNI', 'CE', 'RUC', 'PASAPORTE']).optional(),
    docNumero: z.string().trim().max(15).optional(),
    razonSocial: z.string().trim().max(200).optional(),
    direccion: z.string().trim().max(200).optional(),
  })
  .refine((d) => d.tipo !== 'FACTURA' || (/^(10|20)\d{9}$/.test(d.docNumero ?? '') && (d.razonSocial ?? '').length >= 3), {
    message: 'Para factura indica RUC y razón social',
    path: ['docNumero'],
  });

const esquemaPago = z.object({
  metodo: z.enum(['EFECTIVO', 'YAPE', 'TARJETA'], { error: 'Elige el método de pago' }),
  monto: dinero.refine((n) => n > 0, 'El monto debe ser mayor a 0'),
  recibido: dinero.nullish(),
  referencia: z.string().trim().max(80).nullish(),
  etiqueta: z.string().trim().max(40).nullish(),
  items: z.array(z.object({ pedidoItemId: z.number().int().positive(), cantidad: z.number().int().min(1) })).max(50).optional(),
  comprobante: esquemaComprobante.optional(),
});
const pagos = z.array(esquemaPago).min(1, 'Registra al menos un pago').max(20);

// ───── Sesión ─────
router.get('/sesion', async (_req, res) => {
  res.json(await sesion.estado());
});
router.post('/sesion', validar(z.object({ montoInicial: dinero })), async (req, res) => {
  res.status(201).json(await sesion.abrir(req.body, req.usuario));
});
router.post(
  '/sesion/movimientos',
  validar(z.object({ tipo: z.enum(['INGRESO', 'EGRESO']), monto: dinero.refine((n) => n > 0, 'El monto debe ser mayor a 0'), motivo: z.string().trim().min(3, 'Indica el motivo').max(160) })),
  async (req, res) => {
    res.status(201).json(await sesion.registrarMovimiento(req.body, req.usuario));
  },
);
router.post('/sesion/cierre', validar(z.object({ efectivoContado: dinero, observacion: z.string().trim().max(255).nullish() })), async (req, res) => {
  res.json(await sesion.cerrar(req.body, req.usuario));
});

// ───── Cuentas de mesa ─────
router.get('/cuentas', async (_req, res) => {
  res.json(await cobros.cuentasPendientes());
});
router.get('/cuentas/:codigo', async (req, res) => {
  res.json(await cobros.detalle(codigo(req)));
});
router.post('/cuentas/:codigo/pagos', validar(z.object({ pagos })), async (req, res) => {
  res.status(201).json(await cobros.cobrar(codigo(req), req.body.pagos, req.usuario));
});

// ───── Mostrador ─────
router.post(
  '/mostrador',
  validar(
    z.object({
      items: z
        .array(
          z.object({
            productoId: z.number().int().positive(),
            cantidad: z.number().int().min(1).max(50),
            corte: z.enum(['BORDE', 'CENTRO', 'ESQUINA', 'MAS_DORADO']).nullish(),
            nota: z.string().trim().max(160).nullish(),
          }),
        )
        .min(1, 'Agrega al menos un producto')
        .max(30),
      pagos,
      nota: z.string().trim().max(255).nullish(),
    }),
  ),
  async (req, res) => {
    res.status(201).json(await cobros.ventaMostrador(req.body, req.usuario));
  },
);
router.get('/mostrador', async (_req, res) => {
  res.json(await cobros.mostradorPendientes());
});
router.post('/mostrador/:codigo/entregar', async (req, res) => {
  res.json(await cobros.entregarMostrador(codigo(req), req.usuario));
});

// ───── Recojos web ─────
const codigoRecojo = (req) => {
  const c = String(req.params.codigoRecojo ?? '').trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(c)) throw new ErrorHttp(404, 'Código de recojo no válido');
  return c;
};
router.get('/recojos', async (_req, res) => {
  res.json(await recojos.listarHoy());
});
router.get('/recojos/:codigoRecojo', async (req, res) => {
  res.json(await recojos.buscar(codigoRecojo(req)));
});
router.post('/recojos/:codigoRecojo/entregar', validar(z.object({ forzar: z.boolean().default(false) })), async (req, res) => {
  res.json(await recojos.entregar(codigoRecojo(req), req.body, req.usuario));
});

module.exports = router;
