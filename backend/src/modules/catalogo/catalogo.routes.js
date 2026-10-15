const { Router } = require('express');
const { ErrorHttp } = require('../../lib/errores');
const servicio = require('./catalogo.service');

const router = Router();

router.get('/', async (_req, res) => {
  res.json(await servicio.obtenerCatalogo());
});

router.get('/productos/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) throw new ErrorHttp(400, 'Id de producto no válido');
  res.json(await servicio.obtenerProducto(id));
});

module.exports = router;
