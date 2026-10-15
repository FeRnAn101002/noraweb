// Utilidades compartidas de comandas (salón, pagos web y cocina)
const { hoyLima, instanteLima } = require('../../lib/fechas');

// Correlativo del día (se reinicia cada medianoche en Lima)
async function siguienteNumeroComanda(tx) {
  const desde = instanteLima(hoyLima(), '00:00');
  return (await tx.comanda.count({ where: { createdAt: { gte: desde } } })) + 1;
}

module.exports = { siguienteNumeroComanda };
