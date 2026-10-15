const { Router } = require('express');
const { z } = require('zod');
const { validar } = require('../../middlewares/validar');
const { autenticar, permitirRoles } = require('../../middlewares/auth');
const { ErrorHttp } = require('../../lib/errores');
const servicio = require('./usuarios.service');

const router = Router();
router.use(autenticar, permitirRoles()); // solo ADMIN

const id = (req) => {
  const valor = Number(req.params.id);
  if (!Number.isInteger(valor) || valor <= 0) throw new ErrorHttp(400, 'Id no válido');
  return valor;
};

const rol = z.enum(servicio.ROLES_PERSONAL, { error: 'Elige un rol válido' });
const pin = z.string().regex(/^\d{4,6}$/, 'PIN de 4 a 6 dígitos');
const celular = z.string().trim().regex(/^9\d{8}$/, 'Celular de 9 dígitos que empiece con 9');

const esquemaCrear = z.object({
  nombres: z.string().trim().min(2, 'Ingresa el nombre').max(120),
  email: z.email('Correo no válido').toLowerCase(),
  celular: celular.or(z.literal('')).nullish(),
  rol,
  pin: pin.or(z.literal('')).nullish(),
});

const esquemaEditar = z
  .object({
    nombres: z.string().trim().min(2).max(120),
    celular: celular.or(z.literal('')).nullish().transform((v) => v || null),
    rol,
    activo: z.boolean(),
  })
  .partial();

router.get('/usuarios', async (_req, res) => {
  res.json(await servicio.listar());
});

router.post('/usuarios', validar(esquemaCrear), async (req, res) => {
  res.status(201).json(await servicio.crear(req.body, req.usuario));
});

router.patch('/usuarios/:id', validar(esquemaEditar), async (req, res) => {
  res.json(await servicio.actualizar(id(req), req.body, req.usuario));
});

router.post('/usuarios/:id/restablecer-clave', async (req, res) => {
  res.json(await servicio.restablecerClave(id(req), req.usuario));
});

router.put('/usuarios/:id/pin', validar(z.object({ pin: pin.nullable() })), async (req, res) => {
  res.json(await servicio.definirPin(id(req), req.body.pin, req.usuario));
});

module.exports = router;
