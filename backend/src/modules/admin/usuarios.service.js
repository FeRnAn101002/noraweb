const { randomInt } = require('node:crypto');
const bcrypt = require('bcryptjs');
const prisma = require('../../lib/prisma');
const { ErrorHttp } = require('../../lib/errores');
const { registrarAuditoria } = require('../../lib/auditoria');

const ROLES_PERSONAL = ['ADMIN', 'CAJERO', 'COCINA', 'MOZO'];

// Clave temporal legible: 4 letras + 4 números (sin caracteres confusos)
function claveTemporal() {
  const letras = 'abcdefghjkmnpqrstuvwxyz';
  let clave = '';
  for (let i = 0; i < 4; i++) clave += letras[randomInt(letras.length)];
  for (let i = 0; i < 4; i++) clave += randomInt(10);
  return clave.charAt(0).toUpperCase() + clave.slice(1);
}

function aDto(u) {
  return {
    id: u.id,
    nombres: u.nombres,
    email: u.email,
    celular: u.celular,
    rol: u.rol,
    activo: u.activo,
    tienePin: Boolean(u.pinHash),
    debeCambiarClave: u.debeCambiarClave,
    bloqueado: Boolean(u.bloqueadoHasta && u.bloqueadoHasta > new Date()),
    createdAt: u.createdAt,
  };
}

async function obtener(id) {
  const usuario = await prisma.usuario.findUnique({ where: { id } });
  if (!usuario || usuario.rol === 'CLIENTE') throw new ErrorHttp(404, 'Usuario no encontrado');
  return usuario;
}

async function listar() {
  const [personal, clientes] = await Promise.all([
    prisma.usuario.findMany({ where: { rol: { in: ROLES_PERSONAL } }, orderBy: [{ activo: 'desc' }, { rol: 'asc' }, { nombres: 'asc' }] }),
    prisma.usuario.count({ where: { rol: 'CLIENTE' } }),
  ]);
  return { personal: personal.map(aDto), totalClientes: clientes };
}

// CU14: crea la cuenta con clave temporal (se muestra una sola vez al administrador)
async function crear({ nombres, email, celular, rol, pin }, admin) {
  if (await prisma.usuario.findUnique({ where: { email } })) throw new ErrorHttp(409, 'Ese correo ya está registrado');

  const clave = claveTemporal();
  const usuario = await prisma.$transaction(async (tx) => {
    const u = await tx.usuario.create({
      data: {
        nombres,
        email,
        celular: celular || null,
        rol,
        passwordHash: await bcrypt.hash(clave, 10),
        pinHash: pin ? await bcrypt.hash(pin, 10) : null,
        debeCambiarClave: true,
      },
    });
    await registrarAuditoria({ usuarioId: admin.id, entidad: 'usuario', entidadId: u.id, accion: 'CREAR', datos: { email, rol } }, tx);
    return u;
  });
  return { usuario: aDto(usuario), claveTemporal: clave };
}

async function adminsActivos(excluirId) {
  return prisma.usuario.count({ where: { rol: 'ADMIN', activo: true, NOT: { id: excluirId } } });
}

async function actualizar(id, datos, admin) {
  const actual = await obtener(id);

  if (id === admin.id && (datos.activo === false || (datos.rol && datos.rol !== actual.rol))) {
    throw new ErrorHttp(400, 'No puedes desactivarte ni cambiar tu propio rol');
  }
  const dejaDeSerAdmin = actual.rol === 'ADMIN' && actual.activo && (datos.activo === false || (datos.rol && datos.rol !== 'ADMIN'));
  if (dejaDeSerAdmin && (await adminsActivos(id)) === 0) {
    throw new ErrorHttp(400, 'Debe quedar al menos un administrador activo');
  }

  const usuario = await prisma.$transaction(async (tx) => {
    const u = await tx.usuario.update({ where: { id }, data: datos });
    const antes = Object.fromEntries(Object.keys(datos).map((k) => [k, actual[k]]));
    await registrarAuditoria({ usuarioId: admin.id, entidad: 'usuario', entidadId: id, accion: 'EDITAR', datos: { antes, despues: datos } }, tx);
    return u;
  });
  return aDto(usuario);
}

async function restablecerClave(id, admin) {
  await obtener(id);
  const clave = claveTemporal();
  const usuario = await prisma.$transaction(async (tx) => {
    const u = await tx.usuario.update({
      where: { id },
      data: { passwordHash: await bcrypt.hash(clave, 10), debeCambiarClave: true, intentosFallidos: 0, bloqueadoHasta: null },
    });
    await registrarAuditoria({ usuarioId: admin.id, entidad: 'usuario', entidadId: id, accion: 'RESTABLECER_CLAVE' }, tx);
    return u;
  });
  return { usuario: aDto(usuario), claveTemporal: clave };
}

async function definirPin(id, pin, admin) {
  await obtener(id);
  const usuario = await prisma.$transaction(async (tx) => {
    const u = await tx.usuario.update({
      where: { id },
      data: { pinHash: pin ? await bcrypt.hash(pin, 10) : null, intentosFallidos: 0, bloqueadoHasta: null },
    });
    await registrarAuditoria({ usuarioId: admin.id, entidad: 'usuario', entidadId: id, accion: pin ? 'DEFINIR_PIN' : 'QUITAR_PIN' }, tx);
    return u;
  });
  return aDto(usuario);
}

module.exports = { ROLES_PERSONAL, listar, crear, actualizar, restablecerClave, definirPin };
