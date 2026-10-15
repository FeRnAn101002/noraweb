const { Router } = require('express');
const { autenticar, permitirRoles } = require('../../middlewares/auth');
const { ErrorHttp } = require('../../lib/errores');
const servicio = require('./reportes.service');

const router = Router();
router.use(autenticar, permitirRoles()); // solo ADMIN

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
function rango(req) {
  const { desde, hasta } = req.query;
  if (!FECHA.test(desde ?? '') || !FECHA.test(hasta ?? '')) throw new ErrorHttp(400, 'Indica desde y hasta (AAAA-MM-DD)');
  return { desde, hasta };
}

router.get('/resumen', async (req, res) => {
  res.json(await servicio.resumen(rango(req)));
});

router.get('/ventas.csv', async (req, res) => {
  const r = rango(req);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="ventas_${r.desde}_${r.hasta}.csv"`);
  res.send(await servicio.detalleCsv(r));
});

module.exports = router;
