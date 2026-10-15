const { Router } = require('express');
const { z } = require('zod');
const { validar } = require('../../middlewares/validar');
const { autenticar, permitirRoles } = require('../../middlewares/auth');
const { ErrorHttp } = require('../../lib/errores');
const servicio = require('./stock.service');

const router = Router();
router.use(autenticar);

const cantidad = z.number({ error: 'Ingresa un número' }).int('Debe ser un número entero').min(0, 'No puede ser negativo').max(5000);
const motivo = z.string().trim().min(3, 'Indica el motivo del cambio').max(255);
const FECHA = /^\d{4}-\d{2}-\d{2}$/;

function idProducto(req) {
  const id = Number(req.params.productoId);
  if (!Number.isInteger(id) || id <= 0) throw new ErrorHttp(400, 'Id de producto no válido');
  return id;
}

router.get('/dia', permitirRoles('COCINA'), async (req, res) => {
  const fecha = req.query.fecha;
  if (fecha && !FECHA.test(fecha)) throw new ErrorHttp(400, 'Fecha no válida (AAAA-MM-DD)');
  res.json(await servicio.stockDelDia(fecha));
});

router.post(
  '/dia/produccion',
  permitirRoles('COCINA'),
  validar(
    z.object({
      items: z.array(z.object({ productoId: z.number().int().positive(), produccion: cantidad })).min(1, 'Registra al menos un producto'),
    }),
  ),
  async (req, res) => {
    res.status(201).json(await servicio.registrarProduccion({ items: req.body.items, usuario: req.usuario }));
  },
);

router.patch(
  '/dia/:productoId',
  permitirRoles(), // solo ADMIN
  validar(z.object({ produccion: cantidad, motivo })),
  async (req, res) => {
    res.json(await servicio.ajustarProduccion({ productoId: idProducto(req), ...req.body, usuario: req.usuario }));
  },
);

router.patch(
  '/continuo/:productoId',
  permitirRoles(),
  validar(z.object({ stockActual: cantidad, motivo })),
  async (req, res) => {
    res.json(await servicio.ajustarStockContinuo({ productoId: idProducto(req), ...req.body, usuario: req.usuario }));
  },
);

router.get('/preventa', permitirRoles(), async (_req, res) => {
  res.json(await servicio.preventa());
});

router.put(
  '/preventa/:fecha',
  permitirRoles(),
  validar(z.object({ items: z.array(z.object({ productoId: z.number().int().positive(), cupoPreventa: cantidad })).min(1) })),
  async (req, res) => {
    if (!FECHA.test(req.params.fecha)) throw new ErrorHttp(400, 'Fecha no válida (AAAA-MM-DD)');
    res.json(await servicio.guardarCupos({ fecha: req.params.fecha, items: req.body.items, usuario: req.usuario }));
  },
);

module.exports = router;
