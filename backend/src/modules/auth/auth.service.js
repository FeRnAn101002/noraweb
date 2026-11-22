const bcrypt = require('bcryptjs');
const prisma = require('../../lib/prisma');
const { ErrorHttp } = require('../../lib/errores');
const { firmarToken } = require('../../middlewares/auth');

const MAX_INTENTOS = 5;
const MINUTOS_BLOQUEO = 15;

function usuarioPublico(u) {
  return {
    id: u.id,
    nombres: u.nombres,
    email: u.email,
    celular: u.celular,
    rol: u.rol,
    debeCambiarClave: u.debeCambiarClave,
  };
}

async function registrarCliente({ nombres, email, celular, password }) {
  const existe = await prisma.usuario.findUnique({ where: { email } });
  if (existe) throw new ErrorHttp(409, 'Ese correo ya está registrado. ¿Olvidaste tu contraseña?');

  const usuario = await prisma.usuario.create({
    data: {
      nombres,
      email,
      celular,
      passwordHash: await bcrypt.hash(password, 10),
      rol: 'CLIENTE',
      consentimientoAt: new Date(),
    },
  });
  return { token: firmarToken(usuario), usuario: usuarioPublico(usuario) };
}

// Hash de relleno: se compara cuando el usuario no existe para que la respuesta tarde lo mismo
// y no revele qué correos están registrados
const HASH_FALSO = bcrypt.hashSync('noraweb-hash-de-relleno', 10);

// CU01 flujo 5a: tras 5 intentos fallidos se bloquea el acceso 15 minutos
async function verificarCredencial(usuario, valor, hash) {
  if (!usuario || !usuario.activo || !hash) {
    await bcrypt.compare(valor, HASH_FALSO);
    throw new ErrorHttp(401, 'Correo o clave incorrectos');
  }

  if (usuario.bloqueadoHasta && usuario.bloqueadoHasta > new Date()) {
    throw new ErrorHttp(423, 'Cuenta bloqueada temporalmente por intentos fallidos. Intenta en 15 minutos');
  }

  const ok = await bcrypt.compare(valor, hash);
  if (!ok) {
    const intentos = usuario.intentosFallidos + 1;
    await prisma.usuario.update({
      where: { id: usuario.id },
      data: {
        intentosFallidos: intentos >= MAX_INTENTOS ? 0 : intentos,
        bloqueadoHasta: intentos >= MAX_INTENTOS ? new Date(Date.now() + MINUTOS_BLOQUEO * 60_000) : null,
      },
    });
    throw new ErrorHttp(401, 'Correo o clave incorrectos');
  }

  if (usuario.intentosFallidos > 0 || usuario.bloqueadoHasta) {
    await prisma.usuario.update({ where: { id: usuario.id }, data: { intentosFallidos: 0, bloqueadoHasta: null } });
  }
  return { token: firmarToken(usuario), usuario: usuarioPublico(usuario) };
}

async function login({ email, password }) {
  const usuario = await prisma.usuario.findUnique({ where: { email } });
  return verificarCredencial(usuario, password, usuario?.passwordHash);
}

// Ingreso rápido del personal en los equipos del local
async function loginPin({ email, pin }) {
  const encontrado = await prisma.usuario.findUnique({ where: { email } });
  // Los clientes no usan PIN: se tratan como si el usuario no existiera (misma respuesta y mismo tiempo)
  const usuario = encontrado?.rol === 'CLIENTE' ? null : encontrado;
  return verificarCredencial(usuario, pin, usuario?.pinHash);
}

async function perfil(id) {
  const usuario = await prisma.usuario.findUnique({ where: { id } });
  if (!usuario || !usuario.activo) throw new ErrorHttp(404, 'Usuario no encontrado');
  return usuarioPublico(usuario);
}

async function cambiarClave(id, { actual, nueva }) {
  const usuario = await prisma.usuario.findUnique({ where: { id } });
  if (!usuario || !(await bcrypt.compare(actual, usuario.passwordHash))) {
    throw new ErrorHttp(400, 'Tu clave actual no es correcta');
  }
  if (actual === nueva) throw new ErrorHttp(400, 'La nueva clave debe ser distinta de la actual');

  const actualizado = await prisma.usuario.update({
    where: { id },
    data: { passwordHash: await bcrypt.hash(nueva, 10), debeCambiarClave: false },
  });
  return { token: firmarToken(actualizado), usuario: usuarioPublico(actualizado) };
}

module.exports = { registrarCliente, login, loginPin, perfil, cambiarClave, usuarioPublico };
