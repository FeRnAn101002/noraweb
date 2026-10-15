const { Router } = require('express');
const { z } = require('zod');
const { validar } = require('../../middlewares/validar');
const { autenticar, permitirRoles } = require('../../middlewares/auth');
const { ErrorHttp } = require('../../lib/errores');
const servicio = require('./cocina.service');

const router = Router();
router.use(autenticar, permitirRoles('COCINA'));

const id = (req) => {
  const n = Number(req.params.id);
  if (!Number.isInteger(n) || n <= 0) throw new ErrorHttp(400, 'Id no válido');
  return n;
};

router.get('/comandas', async (_req, res) => {
  res.json(await servicio.tablero());
});

router.patch(
  '/comandas/:id/estado',
  validar(z.object({ estado: z.enum(['NUEVA', 'EN_PREPARACION', 'LISTA'], { error: 'Estado no válido' }) })),
  async (req, res) => {
    res.json(await servicio.cambiarEstado(id(req), req.body.estado));
  },
);

router.post('/comandas/:id/impresa', async (req, res) => {
  await servicio.marcarImpresa(id(req));
  res.status(204).end();
});

module.exports = router;
