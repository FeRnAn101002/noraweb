const { Router } = require('express');
const { z } = require('zod');
const { validar } = require('../../middlewares/validar');
const { autenticar, permitirRoles } = require('../../middlewares/auth');
const { limitarPorIp } = require('../../middlewares/limitador');
const { ErrorHttp } = require('../../lib/errores');
const servicio = require('./reclamos.service');

const router = Router();

const texto = (min, max, mensaje) => z.string().trim().min(min, mensaje).max(max);

const esquemaReclamo = z
  .object({
    tipo: z.enum(['RECLAMO', 'QUEJA'], { error: 'Elige reclamo o queja' }),
    nombres: texto(3, 160, 'Ingresa tu nombre completo'),
    docTipo: z.enum(['DNI', 'CE', 'PASAPORTE', 'RUC'], { error: 'Elige el tipo de documento' }),
    docNumero: z.string().trim().regex(/^[A-Za-z0-9]{8,15}$/, 'Documento no válido'),
    domicilio: texto(5, 255, 'Ingresa tu domicilio'),
    email: z.email('Correo no válido').toLowerCase(),
    telefono: z.string().trim().regex(/^\+?\d{6,15}$/, 'Teléfono no válido').or(z.literal('')).nullish(),
    menorEdad: z.boolean().default(false),
    apoderado: z.string().trim().max(160).nullish(),
    bienTipo: z.enum(['PRODUCTO', 'SERVICIO'], { error: 'Indica si es un producto o un servicio' }),
    bienDescripcion: texto(3, 500, 'Describe el producto o servicio'),
    montoReclamado: z.number().min(0).max(100_000).multipleOf(0.01).nullish(),
    numeroPedido: z.string().trim().max(20).nullish(),
    detalle: texto(10, 3000, 'Cuéntanos qué pasó (mínimo 10 caracteres)'),
    pedidoCliente: texto(5, 2000, 'Indica qué solución esperas'),
    respuestaPor: z.enum(['CORREO', 'DOMICILIO']).default('CORREO'),
    declaracion: z.literal(true, { error: 'Debes confirmar que la información es verdadera' }),
  })
  .refine((d) => !d.menorEdad || (d.apoderado && d.apoderado.length >= 3), {
    message: 'Si eres menor de edad, indica el nombre de tu padre, madre o apoderado',
    path: ['apoderado'],
  })
  .refine((d) => d.docTipo !== 'DNI' || /^\d{8}$/.test(d.docNumero), { message: 'El DNI tiene 8 dígitos', path: ['docNumero'] });

// Público, con límite por IP para evitar envíos masivos
router.post(
  '/reclamos',
  limitarPorIp({ maximo: 5, ventanaMs: 60 * 60_000, mensaje: 'Ya registraste varios reclamos en la última hora. Intenta más tarde' }),
  validar(esquemaReclamo),
  async (req, res) => {
    const { declaracion: _ok, telefono, apoderado, menorEdad, ...datos } = req.body;
    res.status(201).json(
      await servicio.registrar({ ...datos, telefono: telefono || null, menorEdad, apoderado: menorEdad ? apoderado : null }),
    );
  },
);

router.get('/admin/reclamos', autenticar, permitirRoles(), async (req, res) => {
  const { estado } = req.query;
  if (estado && !['PENDIENTE', 'RESPONDIDO'].includes(estado)) throw new ErrorHttp(400, 'Estado no válido');
  res.json(await servicio.listar({ estado }));
});

router.post(
  '/admin/reclamos/:id/respuesta',
  autenticar,
  permitirRoles(),
  validar(z.object({ respuesta: texto(20, 5000, 'Escribe una respuesta de al menos 20 caracteres') })),
  async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) throw new ErrorHttp(400, 'Id no válido');
    res.json(await servicio.responder(id, req.body.respuesta, req.usuario));
  },
);

module.exports = router;
