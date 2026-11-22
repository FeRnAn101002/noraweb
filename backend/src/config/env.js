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
  // URL pública de la tienda (enlaces en correos)
  urlPublica: process.env.URL_PUBLICA || 'http://localhost:5173',
  // "simulador" (desarrollo sin credenciales), "yape" (QR del negocio, confirmado en caja) o "izipay"
  pasarela: process.env.PASARELA || 'simulador',
  izipay: {
    usuario: process.env.IZIPAY_USERNAME || '',
    password: process.env.IZIPAY_PASSWORD || '',
    publicKey: process.env.IZIPAY_PUBLIC_KEY || '',
    hmacKey: process.env.IZIPAY_HMAC_KEY || '',
    apiUrl: process.env.IZIPAY_API_URL || 'https://api.micuentaweb.pe',
    staticUrl: process.env.IZIPAY_STATIC_URL || 'https://static.micuentaweb.pe',
    ipnUrl: process.env.IZIPAY_IPN_URL || '',
  },
};

env.esDesarrollo = env.nodeEnv === 'development';
// El simulador de pagos solo existe en desarrollo y pruebas; cualquier otro valor de NODE_ENV (incluso mal escrito) lo desactiva
env.permiteSimulador = ['development', 'test'].includes(env.nodeEnv);

module.exports = env;
