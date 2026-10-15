const { Router } = require('express');
const { ErrorHttp } = require('../../lib/errores');
const servicio = require('./catalogo.service');

const router = Router();
const FECHA = /^\d{4}-\d{2}-\d{2}$/;

function fechaConsulta(req) {
  const { fecha } = req.query;
  if (fecha === undefined) return undefined;
  if (!FECHA.test(fecha)) throw new ErrorHttp(400, 'Fecha no válida (AAAA-MM-DD)');
  return fecha;
}

router.get('/', async (req, res) => {
  res.json(await servicio.obtenerCatalogo(fechaConsulta(req)));
});

router.get('/productos/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) throw new ErrorHttp(400, 'Id de producto no válido');
  res.json(await servicio.obtenerProducto(id, fechaConsulta(req)));
});

module.exports = router;
