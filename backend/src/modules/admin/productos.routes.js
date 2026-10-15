const { Router } = require('express');
const { z } = require('zod');
const { validar } = require('../../middlewares/validar');
const { autenticar, permitirRoles } = require('../../middlewares/auth');
const { ErrorHttp } = require('../../lib/errores');
const { subirImagen, manejarSubida } = require('../../lib/subidas');
const servicio = require('./productos.service');

const router = Router();
router.use(autenticar, permitirRoles()); // solo ADMIN

const id = (req) => {
  const valor = Number(req.params.id);
  if (!Number.isInteger(valor) || valor <= 0) throw new ErrorHttp(400, 'Id no válido');
  return valor;
};

const esquemaProducto = z.object({
  categoriaId: z.number().int().positive('Elige una categoría'),
  nombre: z.string().trim().min(3, 'Mínimo 3 caracteres').max(120),
  descripcion: z.string().trim().max(500).nullish().transform((v) => v || null),
  // CU13 flujo 2a: precio cero o negativo no se guarda
  precio: z.number({ error: 'Ingresa el precio' }).positive('El precio debe ser mayor a 0').max(9999).multipleOf(0.01, 'Máximo 2 decimales'),
  tipoStock: z.enum(['DIARIO', 'CONTINUO']).default('DIARIO'),
  stockActual: z.number().int().min(0).nullish(),
  admiteCorte: z.boolean().default(false),
  productoBaseId: z.number().int().positive().nullish().transform((v) => v ?? null),
  porcionesPorUnidad: z.number().int().min(1).max(100).default(1),
  anticipacionDias: z.number().int().min(0).max(7).default(0),
  orden: z.number().int().min(0).default(0),
  activo: z.boolean().default(true),
});

// En la edición todos los campos son opcionales y no se aplican valores por defecto
const esquemaEdicion = esquemaProducto
  .extend({
    tipoStock: z.enum(['DIARIO', 'CONTINUO']).optional(),
    admiteCorte: z.boolean().optional(),
    porcionesPorUnidad: z.number().int().min(1).max(100).optional(),
    anticipacionDias: z.number().int().min(0).max(7).optional(),
    orden: z.number().int().min(0).optional(),
    activo: z.boolean().optional(),
    productoBaseId: z.number().int().positive().nullish(),
  })
  .omit({ stockActual: true }) // el stock de bebidas se cambia en Stock, con motivo
  .partial();

const esquemaCategoria = z.object({
  nombre: z.string().trim().min(3, 'Mínimo 3 caracteres').max(80),
  orden: z.number().int().min(0).default(0),
  activo: z.boolean().default(true),
});

router.get('/productos', async (_req, res) => {
  res.json(await servicio.listar());
});

router.post('/productos', validar(esquemaProducto), async (req, res) => {
  res.status(201).json(await servicio.crear(req.body, req.usuario));
});

router.patch('/productos/:id', validar(esquemaEdicion), async (req, res) => {
  res.json(await servicio.actualizar(id(req), req.body, req.usuario));
});

router.post('/productos/:id/imagen', manejarSubida(subirImagen('productos')), async (req, res) => {
  res.json(await servicio.guardarImagen(id(req), req.file, req.usuario));
});

router.get('/categorias', async (_req, res) => {
  res.json(await servicio.listarCategorias());
});

router.post('/categorias', validar(esquemaCategoria), async (req, res) => {
  res.status(201).json(await servicio.guardarCategoria(null, req.body));
});

router.patch('/categorias/:id', validar(esquemaCategoria.partial()), async (req, res) => {
  res.json(await servicio.guardarCategoria(id(req), req.body));
});

module.exports = router;
