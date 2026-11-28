const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const env = require('./config/env');
const { noEncontrado, manejadorErrores } = require('./middlewares/errores');
const { RAIZ_SUBIDAS } = require('./lib/subidas');

const app = express();

app.disable('x-powered-by');
app.set('trust proxy', 1); // detrás de Nginx en producción
app.use(helmet());
app.use(cors({ origin: env.corsOrigin }));
app.use(express.json({ limit: '1mb' }));
if (env.nodeEnv !== 'test') app.use(morgan(env.esDesarrollo ? 'dev' : 'combined'));

// Imágenes de productos subidas por el administrador
app.use('/uploads', express.static(RAIZ_SUBIDAS, { maxAge: '7d', index: false }));

app.use('/api', require('./modules/sistema/sistema.routes'));
app.use('/api/auth', require('./modules/auth/auth.routes'));
app.use('/api/catalogo', require('./modules/catalogo/catalogo.routes'));
app.use('/api/stock', require('./modules/stock/stock.routes'));
app.use('/api/admin', require('./modules/admin/productos.routes'));
app.use('/api/admin', require('./modules/admin/usuarios.routes'));
app.use('/api/pedidos', require('./modules/pedidos/pedidos.routes'));
app.use('/api/solicitudes', require('./modules/pedidos/solicitudes.routes'));
app.use('/api/pagos', require('./modules/pagos/pagos.routes'));
app.use('/api', require('./modules/negocio/negocio.routes'));
app.use('/api', require('./modules/reclamos/reclamos.routes'));
app.use('/api/salon', require('./modules/salon/salon.routes'));
app.use('/api/cocina', require('./modules/cocina/cocina.routes'));
app.use('/api/caja', require('./modules/caja/caja.routes'));
app.use('/api/admin/reportes', require('./modules/reportes/reportes.routes'));

app.use(noEncontrado);
app.use(manejadorErrores);

module.exports = app;
