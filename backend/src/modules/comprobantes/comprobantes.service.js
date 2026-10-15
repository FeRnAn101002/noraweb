// Comprobantes de venta. Mientras la facturación electrónica (PSE/OSE) no esté integrada, NoraWeb emite una
// NOTA DE VENTA interna con correlativo propio y deja indicado si el cliente pidió boleta o factura,
// que se emite en el sistema de facturación vigente del negocio (RN12).
const { ErrorHttp } = require('../../lib/errores');

const TASA_IGV = 0.18;
const SERIE_NOTA_VENTA = 'NV01';

const centimos = (n) => Math.round(Number(n) * 100);

// Desglose de un precio que incluye IGV
function desgloseIgv(total) {
  const t = centimos(total);
  const base = Math.round(t / (1 + TASA_IGV));
  return { opGravada: base / 100, igv: (t - base) / 100, total: t / 100 };
}

// Siguiente número de la serie, bloqueando la fila para que no se repita
async function siguienteNumero(tx, serie) {
  const filas = await tx.$queryRaw`SELECT id, correlativo FROM serie_comprobante WHERE serie = ${serie} AND activo = 1 FOR UPDATE`;
  if (!filas.length) throw new ErrorHttp(500, `No existe la serie ${serie}`);
  const numero = Number(filas[0].correlativo) + 1;
  await tx.serieComprobante.update({ where: { serie }, data: { correlativo: numero } });
  return numero;
}

/**
 * Emite el comprobante de un pago.
 * @param {object} tx  cliente de transacción
 * @param {{pedidoId:number, pagoId?:number, monto:number, datos?:{tipo?:string, docTipo?:string, docNumero?:string, razonSocial?:string, direccion?:string}}} p
 */
async function emitir(tx, { pedidoId, pagoId = null, monto, datos = {} }) {
  const solicitado = datos.tipo && datos.tipo !== 'NOTA_VENTA' ? datos.tipo : null;
  if (solicitado === 'FACTURA' && !/^(10|20)\d{9}$/.test(datos.docNumero ?? '')) {
    throw new ErrorHttp(400, 'Para factura se necesita un RUC válido');
  }

  const { opGravada, igv, total } = desgloseIgv(monto);
  return tx.comprobante.create({
    data: {
      pedidoId,
      pagoId,
      tipo: 'NOTA_VENTA',
      tipoSolicitado: solicitado,
      serie: SERIE_NOTA_VENTA,
      numero: await siguienteNumero(tx, SERIE_NOTA_VENTA),
      docTipo: datos.docTipo ?? (solicitado === 'FACTURA' ? 'RUC' : 'NINGUNO'),
      docNumero: datos.docNumero || null,
      razonSocial: datos.razonSocial || null,
      direccion: datos.direccion || null,
      opGravada,
      igv,
      total,
      estadoSunat: 'NO_APLICA',
    },
  });
}

function aDto(c) {
  return {
    id: c.id,
    tipo: c.tipo,
    tipoSolicitado: c.tipoSolicitado,
    serie: c.serie,
    numero: c.numero,
    numeroCompleto: `${c.serie}-${String(c.numero).padStart(8, '0')}`,
    docTipo: c.docTipo,
    docNumero: c.docNumero,
    razonSocial: c.razonSocial,
    opGravada: Number(c.opGravada),
    igv: Number(c.igv),
    total: Number(c.total),
    createdAt: c.createdAt,
  };
}

module.exports = { TASA_IGV, desgloseIgv, emitir, aDto, centimos };
