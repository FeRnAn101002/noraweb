const prisma = require('./prisma');

// Registra quién cambió qué, cuándo y por qué (RF20, RN10, ajustes de stock, cambios de precio).
// Acepta un cliente de transacción para que el registro sea atómico con el cambio.
function registrarAuditoria({ usuarioId, entidad, entidadId, accion, motivo = null, datos = null }, cliente = prisma) {
  return cliente.auditoria.create({ data: { usuarioId, entidad, entidadId, accion, motivo, datos } });
}

module.exports = { registrarAuditoria };
