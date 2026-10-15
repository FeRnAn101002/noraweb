const { ErrorHttp } = require('../lib/errores');

// Límite simple de peticiones por IP en memoria (suficiente para un solo servidor).
// Protege formularios públicos (reclamos, registro) contra envíos masivos.
function limitarPorIp({ maximo, ventanaMs, mensaje = 'Demasiados intentos. Espera unos minutos e intenta de nuevo' }) {
  const registros = new Map();

  return (req, _res, next) => {
    if (process.env.NODE_ENV === 'test') return next();
    const ahora = Date.now();
    const ip = req.ip;
    const recientes = (registros.get(ip) ?? []).filter((t) => ahora - t < ventanaMs);
    if (recientes.length >= maximo) return next(new ErrorHttp(429, mensaje));
    recientes.push(ahora);
    registros.set(ip, recientes);
    if (registros.size > 10_000) registros.clear(); // evita crecer sin límite
    next();
  };
}

module.exports = { limitarPorIp };
