const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { ErrorHttp } = require('../lib/errores');

function firmarToken(usuario) {
  return jwt.sign({ sub: usuario.id, rol: usuario.rol, nombres: usuario.nombres }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
  });
}

function verificarToken(token) {
  return jwt.verify(token, env.jwtSecret);
}

// Exige un JWT válido en "Authorization: Bearer <token>"
function autenticar(req, _res, next) {
  const [tipo, token] = (req.headers.authorization || '').split(' ');
  if (tipo !== 'Bearer' || !token) return next(new ErrorHttp(401, 'Inicia sesión para continuar'));
  try {
    const payload = verificarToken(token);
    req.usuario = { id: Number(payload.sub), rol: payload.rol, nombres: payload.nombres };
    next();
  } catch {
    next(new ErrorHttp(401, 'Tu sesión expiró. Vuelve a iniciar sesión'));
  }
}

// El administrador tiene acceso a todos los módulos
function permitirRoles(...roles) {
  return (req, _res, next) => {
    if (!req.usuario) return next(new ErrorHttp(401, 'Inicia sesión para continuar'));
    if (req.usuario.rol !== 'ADMIN' && !roles.includes(req.usuario.rol)) {
      return next(new ErrorHttp(403, 'No tienes permiso para esta acción'));
    }
    next();
  };
}

module.exports = { firmarToken, verificarToken, autenticar, permitirRoles };
