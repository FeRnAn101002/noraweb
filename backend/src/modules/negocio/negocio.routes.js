const { Router } = require('express');
const { z } = require('zod');
const prisma = require('../../lib/prisma');
const { validar } = require('../../middlewares/validar');
const { autenticar, permitirRoles } = require('../../middlewares/auth');
const { registrarAuditoria } = require('../../lib/auditoria');
const { ErrorHttp } = require('../../lib/errores');
const { subirImagen, manejarSubida, borrarSubida } = require('../../lib/subidas');
const { obtenerNegocio, obtenerFeriados } = require('./negocio');
const { obtenerYape } = require('../pagos/yape.config');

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

// Cuenta Yape del negocio: número, titular y QR que se muestran al pagar
const guardarYape = (valor) => prisma.configuracion.upsert({ where: { clave: 'yape' }, update: { valor }, create: { clave: 'yape', valor } });

router.get('/admin/yape', autenticar, permitirRoles(), async (_req, res) => {
  res.json(await obtenerYape());
});

router.put(
  '/admin/yape',
  autenticar,
  permitirRoles(),
  validar(
    z.object({
      numero: z.string().trim().regex(/^9\d{8}$/, 'Celular de 9 dígitos que empiece con 9').or(z.literal('')),
      titular: z.string().trim().max(80),
    }),
  ),
  async (req, res) => {
    const antes = await obtenerYape();
    const valor = { ...antes, ...req.body };
    await guardarYape(valor);
    await registrarAuditoria({ usuarioId: req.usuario.id, entidad: 'configuracion', entidadId: 0, accion: 'EDITAR_YAPE', datos: { antes, despues: valor } });
    res.json(valor);
  },
);

router.post('/admin/yape/qr', autenticar, permitirRoles(), manejarSubida(subirImagen('yape')), async (req, res) => {
  if (!req.file) throw new ErrorHttp(400, 'Adjunta la imagen del QR');
  const antes = await obtenerYape();
  const valor = { ...antes, qrUrl: `/uploads/yape/${req.file.filename}` };
  await guardarYape(valor);
  borrarSubida(antes.qrUrl);
  await registrarAuditoria({ usuarioId: req.usuario.id, entidad: 'configuracion', entidadId: 0, accion: 'CAMBIAR_QR_YAPE' });
  res.json(valor);
});

module.exports = router;
