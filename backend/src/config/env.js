const fs = require('node:fs');
const path = require('node:path');
const { parseEnv } = require('node:util');

// Carga backend/.env si existe, sin pisar variables ya definidas en el entorno.
// (Se usa util.parseEnv en vez de process.loadEnvFile porque este último no existe dentro de Jest.)
const archivoEnv = path.join(__dirname, '..', '..', '.env');
if (fs.existsSync(archivoEnv)) {
  for (const [clave, valor] of Object.entries(parseEnv(fs.readFileSync(archivoEnv, 'utf8')))) {
    if (process.env[clave] === undefined) process.env[clave] = valor;
  }
}

function requerida(nombre) {
  const valor = process.env[nombre];
  if (!valor) throw new Error(`Falta la variable de entorno ${nombre}`);
  return valor;
}

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 4000),
  databaseUrl: requerida('DATABASE_URL'),
  jwtSecret: requerida('JWT_SECRET'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '12h',
  corsOrigin: (process.env.CORS_ORIGIN || 'http://localhost:5173')
    .split(',')
    .map((o) => o.trim()),
  smtp: {
    host: process.env.SMTP_HOST || 'localhost',
    port: Number(process.env.SMTP_PORT || 1025),
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
  },
  mailFrom: process.env.MAIL_FROM || 'Pastel de Choclo Nora <pedidos@noraweb.local>',
};

env.esDesarrollo = env.nodeEnv === 'development';

module.exports = env;
