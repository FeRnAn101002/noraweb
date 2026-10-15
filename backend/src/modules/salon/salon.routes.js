const { Router } = require('express');
const { z } = require('zod');
const { validar } = require('../../middlewares/validar');
const { autenticar, permitirRoles } = require('../../middlewares/auth');
const { ErrorHttp } = require('../../lib/errores');
const servicio = require('./salon.service');

const router = Router();
router.use(autenticar, permitirRoles('MOZO', 'CAJERO'));

const idMesa = z.number().int().positive();
const motivo = z.string().trim().min(3, 'Indica el motivo del cambio').max(255);
const corte = z.enum(['BORDE', 'CENTRO', 'ESQUINA', 'MAS_DORADO']);

const entero = (valor, nombre = 'Id') => {
  const n = Number(valor);
  if (!Number.isInteger(n) || n <= 0) throw new ErrorHttp(400, `${nombre} no válido`);
  return n;
};
const codigo = (req) => {
  if (!/^NW-[A-Z0-9]{6}$/.test(req.params.codigo)) throw new ErrorHttp(404, 'Pedido no encontrado');
  return req.params.codigo;
};

router.get('/mesas', async (_req, res) => {
  res.json(await servicio.plano());
});

router.post(
  '/pedidos',
  validar(z.object({ mesaIds: z.array(idMesa).min(1, 'Elige al menos una mesa').max(8), comensales: z.number().int().min(1).max(40).nullish() })),
  async (req, res) => {
    res.status(201).json(await servicio.abrir(req.body, req.usuario));
  },
);

router.get('/pedidos/:codigo', async (req, res) => {
  res.json(await servicio.detalle(codigo(req)));
});

router.post('/pedidos/:codigo/mesas', validar(z.object({ mesaId: idMesa })), async (req, res) => {
  res.json(await servicio.unirMesa(codigo(req), req.body.mesaId, req.usuario));
});

router.delete('/pedidos/:codigo/mesas/:mesaId', async (req, res) => {
  res.json(await servicio.quitarMesa(codigo(req), entero(req.params.mesaId, 'Mesa'), req.usuario));
});

router.post('/pedidos/:codigo/mover', validar(z.object({ mesaIds: z.array(idMesa).min(1).max(8) })), async (req, res) => {
  res.json(await servicio.mover(codigo(req), req.body.mesaIds, req.usuario));
});

router.post('/pedidos/:codigo/liberar', async (req, res) => {
  await servicio.liberar(codigo(req), req.usuario);
  res.status(204).end();
});

router.post(
  '/pedidos/:codigo/comandas',
  validar(
    z.object({
      items: z
        .array(
          z.object({
            productoId: z.number().int().positive(),
            cantidad: z.number().int().min(1).max(50),
            corte: corte.nullish(),
            nota: z.string().trim().max(160).nullish(),
          }),
        )
        .min(1, 'Agrega al menos un producto')
        .max(30),
    }),
  ),
  async (req, res) => {
    res.status(201).json(await servicio.enviarComanda(codigo(req), req.body.items, req.usuario));
  },
);

router.post('/pedidos/:codigo/cuenta', async (req, res) => {
  res.json(await servicio.pedirCuenta(codigo(req), req.usuario));
});

router.post(
  '/items/:id/anular',
  validar(z.object({ cantidad: z.number().int().min(1).optional(), motivo })),
  async (req, res) => {
    res.json(await servicio.anularItem(entero(req.params.id), req.body, req.usuario));
  },
);

router.patch(
  '/items/:id',
  validar(z.object({ corte: corte.nullable().optional(), nota: z.string().trim().max(160).nullable().optional(), motivo })),
  async (req, res) => {
    res.json(await servicio.editarItem(entero(req.params.id), req.body, req.usuario));
  },
);

router.post('/comandas/:id/servida', async (req, res) => {
  res.json(await servicio.marcarServida(entero(req.params.id), req.usuario));
});

module.exports = router;
