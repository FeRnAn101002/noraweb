const { Router } = require('express');
const { z } = require('zod');
const prisma = require('../../lib/prisma');
const { validar } = require('../../middlewares/validar');
const { autenticar, permitirRoles } = require('../../middlewares/auth');
const { registrarAuditoria } = require('../../lib/auditoria');
const { obtenerNegocio, obtenerFeriados } = require('./negocio');

const router = Router();

const publico = ({ nombre, razonSocial, ruc, direccion, telefono, email, horario }) => ({
  nombre,
  razonSocial,
  ruc,
  direccion,
  telefono,
  email,
  horario,
});

// Público: datos del proveedor para la Hoja de Reclamación, términos y privacidad
router.get('/negocio', async (_req, res) => {
  res.json(publico(await obtenerNegocio()));
});

const hora = z.string().regex(/^\d{2}:\d{2}$/, 'Formato HH:MM');
const correoOpcional = z.email('Correo no válido').or(z.literal(''));

const esquemaNegocio = z.object({
  nombre: z.string().trim().min(3).max(120),
  razonSocial: z.string().trim().max(200),
  ruc: z.string().trim().regex(/^(10|20)\d{9}$/, 'RUC de 11 dígitos que empiece con 10 o 20').or(z.literal('')),
  direccion: z.string().trim().min(5, 'Ingresa la dirección del local').max(255),
  telefono: z.string().trim().max(20),
  email: correoOpcional,
  emailReclamos: correoOpcional,
  horario: z.object({ apertura: hora, cierre: hora }),
});

const esquemaFeriados = z.object({
  fechas: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha AAAA-MM-DD')).max(100),
});

router.get('/admin/negocio', autenticar, permitirRoles(), async (_req, res) => {
  res.json({ negocio: await obtenerNegocio(), feriados: await obtenerFeriados() });
});

router.put('/admin/negocio', autenticar, permitirRoles(), validar(esquemaNegocio), async (req, res) => {
  const antes = await obtenerNegocio();
  const valor = { ...antes, ...req.body };
  await prisma.configuracion.upsert({ where: { clave: 'negocio' }, update: { valor }, create: { clave: 'negocio', valor } });
  await registrarAuditoria({ usuarioId: req.usuario.id, entidad: 'configuracion', entidadId: 0, accion: 'EDITAR_NEGOCIO', datos: { antes, despues: valor } });
  res.json({ negocio: valor, feriados: await obtenerFeriados() });
});

router.put('/admin/feriados', autenticar, permitirRoles(), validar(esquemaFeriados), async (req, res) => {
  const valor = { fechas: [...new Set(req.body.fechas)].sort() };
  await prisma.configuracion.upsert({ where: { clave: 'feriados' }, update: { valor }, create: { clave: 'feriados', valor } });
  res.json({ negocio: await obtenerNegocio(), feriados: valor.fechas });
});

module.exports = router;
