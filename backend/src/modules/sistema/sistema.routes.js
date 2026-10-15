const { Router } = require('express');
const prisma = require('../../lib/prisma');
const env = require('../../config/env');
const { enviarCorreo } = require('../../lib/mailer');
const { autenticar, permitirRoles } = require('../../middlewares/auth');

const router = Router();

// Estado de la API y de la base de datos (lo usa el monitoreo y el healthcheck)
router.get('/health', async (_req, res) => {
  let db = 'ok';
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch {
    db = 'error';
  }
  res.status(db === 'ok' ? 200 : 503).json({ status: db === 'ok' ? 'ok' : 'degradado', db, hora: new Date().toISOString() });
});

// Solo en desarrollo: envía un correo de prueba a Mailpit (http://localhost:8025)
if (env.esDesarrollo) {
  router.post('/dev/correo-prueba', autenticar, permitirRoles('ADMIN'), async (req, res) => {
    const info = await enviarCorreo({
      para: req.body?.para || 'prueba@noraweb.local',
      asunto: 'NoraWeb: correo de prueba',
      texto: 'Si ves este correo en Mailpit, el envío SMTP local funciona.',
      html: '<p>Si ves este correo en <b>Mailpit</b>, el envío SMTP local funciona.</p>',
    });
    res.json({ enviado: true, id: info.messageId });
  });
}

module.exports = router;
