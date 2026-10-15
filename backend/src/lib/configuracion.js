const prisma = require('./prisma');

// Lee un valor de la tabla configuracion y lo combina con valores por defecto
async function obtenerConfig(clave, porDefecto = {}) {
  const fila = await prisma.configuracion.findUnique({ where: { clave } });
  return { ...porDefecto, ...(fila?.valor ?? {}) };
}

module.exports = { obtenerConfig };
