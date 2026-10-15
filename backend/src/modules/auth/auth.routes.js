const { Router } = require('express');
const { z } = require('zod');
const { validar } = require('../../middlewares/validar');
const { autenticar } = require('../../middlewares/auth');
const { limitarPorIp } = require('../../middlewares/limitador');
const servicio = require('./auth.service');

const router = Router();

const esquemaRegistro = z.object({
  nombres: z.string().trim().min(2, 'Ingresa tu nombre').max(120),
  email: z.email('Correo no válido').toLowerCase(),
  celular: z.string().trim().regex(/^9\d{8}$/, 'Celular de 9 dígitos que empiece con 9'),
  password: z.string().min(8, 'Mínimo 8 caracteres').max(72),
  aceptaPrivacidad: z.literal(true, { error: 'Debes aceptar la política de privacidad' }),
});

const esquemaLogin = z.object({
  email: z.email('Correo no válido').toLowerCase(),
  password: z.string().min(1, 'Ingresa tu contraseña'),
});

const esquemaPin = z.object({
  email: z.email('Correo no válido').toLowerCase(),
  pin: z.string().regex(/^\d{4,6}$/, 'PIN de 4 a 6 dígitos'),
});

router.post('/registro', limitarPorIp({ maximo: 10, ventanaMs: 60 * 60_000 }), validar(esquemaRegistro), async (req, res) => {
  res.status(201).json(await servicio.registrarCliente(req.body));
});

router.post('/login', validar(esquemaLogin), async (req, res) => {
  res.json(await servicio.login(req.body));
});

router.post('/login-pin', validar(esquemaPin), async (req, res) => {
  res.json(await servicio.loginPin(req.body));
});

router.get('/me', autenticar, async (req, res) => {
  res.json(await servicio.perfil(req.usuario.id));
});

const esquemaCambioClave = z.object({
  actual: z.string().min(1, 'Ingresa tu clave actual'),
  nueva: z
    .string()
    .min(8, 'Mínimo 8 caracteres')
    .max(72)
    .regex(/[A-Za-z]/, 'Debe tener al menos una letra')
    .regex(/\d/, 'Debe tener al menos un número'),
});

router.post('/cambiar-clave', autenticar, validar(esquemaCambioClave), async (req, res) => {
  res.json(await servicio.cambiarClave(req.usuario.id, req.body));
});

module.exports = router;
