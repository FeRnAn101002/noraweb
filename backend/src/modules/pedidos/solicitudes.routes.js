const { Router } = require('express');
const { z } = require('zod');
const { validar } = require('../../middlewares/validar');
const { autenticar, permitirRoles } = require('../../middlewares/auth');
const { ErrorHttp } = require('../../lib/errores');
const servicio = require('./solicitudes.service');

// Revisión de solicitudes de pedido para otro día (caja o administración)
const router = Router();
router.use(autenticar, permitirRoles('CAJERO'));

const codigo = (req) => {
  if (!/^NW-[A-Z0-9]{6}$/.test(req.params.codigo)) throw new ErrorHttp(404, 'Pedido no encontrado');
  return req.params.codigo;
};

router.get('/', async (_req, res) => {
  res.json(await servicio.pendientes());
});

router.post('/:codigo/aprobar', async (req, res) => {
  res.json(await servicio.aprobar(codigo(req), req.usuario));
});

router.post('/:codigo/rechazar', validar(z.object({ motivo: z.string().trim().min(3, 'Indica el motivo').max(160) })), async (req, res) => {
  res.json(await servicio.rechazar(codigo(req), req.body.motivo, req.usuario));
});

module.exports = router;
