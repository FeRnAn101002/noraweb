// Entrega de pedidos anticipados en caja (CU10, RF14, RN08): solo con el código de recojo y el día de recojo.
const prisma = require('../../lib/prisma');
const { ErrorHttp } = require('../../lib/errores');
const { registrarAuditoria } = require('../../lib/auditoria');
const { hoyLima } = require('../../lib/fechas');
const { emitir } = require('../../sockets');
const comprobantes = require('../comprobantes/comprobantes.service');
const { rangoHoy } = require('./sesion.service');

const INCLUIR = {
  cliente: { select: { nombres: true, celular: true } },
  items: { where: { anulado: false }, include: { producto: { select: { nombre: true } } }, orderBy: { id: 'asc' } },
  comandas: true,
  pagos: { where: { estado: 'APROBADO' }, include: { comprobante: true } },
};

function aDto(p) {
  const comprobante = p.pagos.find((pg) => pg.comprobante)?.comprobante;
  return {
    codigo: p.codigo,
    estado: p.estado,
    cliente: p.cliente,
    fechaRecojo: p.fechaRecojo,
    codigoRecojo: p.codigoRecojo,
    total: Number(p.total),
    nota: p.nota,
    datosComprobante: p.datosComprobante,
    enCocina: p.comandas.some((cm) => ['NUEVA', 'EN_PREPARACION'].includes(cm.estado)),
    items: p.items.map((i) => ({ id: i.id, nombre: i.producto.nombre, cantidad: i.cantidad, corte: i.corte, precioUnitario: Number(i.precioUnitario) })),
    comprobante: comprobante ? comprobantes.aDto(comprobante) : null,
  };
}

// Pedidos web que se recogen hoy
async function listarHoy() {
  const { desde, hasta } = rangoHoy();
  const pedidos = await prisma.pedido.findMany({
    where: { canal: 'WEB', fechaRecojo: { gte: desde, lt: hasta }, estado: { in: ['CONFIRMADO', 'LISTO', 'ENTREGADO'] } },
    include: INCLUIR,
    orderBy: { fechaRecojo: 'asc' },
  });
  return pedidos.map(aDto);
}

async function buscar(codigoRecojo) {
  const p = await prisma.pedido.findUnique({ where: { codigoRecojo }, include: INCLUIR });
  if (!p || p.canal !== 'WEB' || !['CONFIRMADO', 'LISTO', 'ENTREGADO'].includes(p.estado)) {
    throw new ErrorHttp(404, 'Código de recojo no válido');
  }
  const dia = hoyLima(p.fechaRecojo);
  if (dia !== hoyLima()) {
    throw new ErrorHttp(409, dia > hoyLima() ? `Este pedido es para el ${dia}` : `Este pedido era para el ${dia} y ya no se entrega`);
  }
  return aDto(p);
}

// Entrega con el código. Si cocina no lo marcó "Listo" se puede entregar igual confirmándolo (queda auditado).
async function entregar(codigoRecojo, { forzar = false }, usuario) {
  await buscar(codigoRecojo); // valida código y día
  const resultado = await prisma.$transaction(async (tx) => {
    const encontrado = await tx.pedido.findUnique({ where: { codigoRecojo }, select: { id: true } });
    await tx.$queryRaw`SELECT id FROM pedido WHERE id = ${encontrado.id} FOR UPDATE`;
    const p = await tx.pedido.findUnique({ where: { id: encontrado.id }, include: INCLUIR });
    if (p.estado === 'ENTREGADO') throw new ErrorHttp(409, 'Este pedido ya fue entregado');
    if (p.estado !== 'LISTO' && !forzar) throw new ErrorHttp(409, 'Cocina aún no marca este pedido como listo');

    await tx.comanda.updateMany({ where: { pedidoId: p.id, estado: { in: ['NUEVA', 'EN_PREPARACION', 'LISTA'] } }, data: { estado: 'ENTREGADA', entregadaAt: new Date() } });
    await tx.pedido.update({ where: { id: p.id }, data: { estado: 'ENTREGADO', cerradoAt: new Date() } });

    // Comprobante con los datos que el cliente indicó al pedir (boleta o factura)
    const pago = p.pagos.find((pg) => pg.metodo === 'PASARELA');
    if (pago && !pago.comprobante) {
      const datos = p.datosComprobante ?? {};
      await comprobantes.emitir(tx, {
        pedidoId: p.id,
        pagoId: pago.id,
        monto: pago.monto,
        datos:
          datos.tipo === 'FACTURA'
            ? { tipo: 'FACTURA', docTipo: 'RUC', docNumero: datos.ruc, razonSocial: datos.razonSocial, direccion: datos.direccion }
            : { tipo: 'BOLETA', docTipo: datos.docNumero ? (datos.docTipo ?? 'DNI') : 'NINGUNO', docNumero: datos.docNumero, razonSocial: datos.nombre },
      });
    }
    await registrarAuditoria(
      { usuarioId: usuario.id, entidad: 'pedido', entidadId: p.id, accion: 'ENTREGAR_WEB', motivo: p.estado !== 'LISTO' ? 'Entregado sin marca de listo en cocina' : null },
      tx,
    );
    return tx.pedido.findUnique({ where: { id: p.id }, include: INCLUIR });
  });

  emitir('cocina', 'comanda:actualizada', { pedido: resultado.codigo });
  emitir('caja', 'caja:actualizada', {});
  return aDto(resultado);
}

module.exports = { listarHoy, buscar, entregar };
