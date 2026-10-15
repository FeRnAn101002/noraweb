const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { ErrorHttp } = require('../lib/errores');
const prisma = require('../lib/prisma');

function firmarToken(usuario) {
  return jwt.sign({ sub: usuario.id, rol: usuario.rol, nombres: usuario.nombres }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
  });
}

function verificarToken(token) {
  return jwt.verify(token, env.jwtSecret);
}

// Exige un JWT válido en "Authorization: Bearer <token>".
// Se consulta el usuario en cada petición para que desactivarlo o cambiarle el rol surta efecto de inmediato.
async function autenticar(req, _res, next) {
  const [tipo, token] = (req.headers.authorization || '').split(' ');
  if (tipo !== 'Bearer' || !token) return next(new ErrorHttp(401, 'Inicia sesión para continuar'));

  let payload;
  try {
    payload = verificarToken(token);
  } catch {
    return next(new ErrorHttp(401, 'Tu sesión expiró. Vuelve a iniciar sesión'));
  }

  const usuario = await prisma.usuario.findUnique({
    where: { id: Number(payload.sub) },
    select: { id: true, rol: true, nombres: true, activo: true, debeCambiarClave: true },
  });
  if (!usuario?.activo) return next(new ErrorHttp(401, 'Tu cuenta no está activa'));

  // Con clave temporal solo se permite consultar el perfil y cambiar la clave (CU14)
  if (usuario.debeCambiarClave && req.baseUrl !== '/api/auth') {
    return next(new ErrorHttp(403, 'Debes cambiar tu clave temporal antes de continuar'));
  }

  req.usuario = { id: usuario.id, rol: usuario.rol, nombres: usuario.nombres };
  next();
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
