// Cobro en caja (CU09, RF13): cuentas de mesa completas o divididas (por ítems, partes iguales o por monto),
// pago mixto (efectivo con vuelto, Yape, tarjeta), comprobante por cada pago y venta de mostrador para llevar.
const prisma = require('../../lib/prisma');
const { ErrorHttp } = require('../../lib/errores');
const { registrarAuditoria } = require('../../lib/auditoria');
const { codigoPedido } = require('../../lib/codigos');
const { hoyLima } = require('../../lib/fechas');
const { emitir } = require('../../sockets');
const { descontarStock } = require('../stock/inventario');
const { siguienteNumeroComanda } = require('../cocina/comandas');
const comprobantes = require('../comprobantes/comprobantes.service');
const { exigirSesionAbierta, rangoHoy } = require('./sesion.service');

const ABIERTOS_SALON = ['ABIERTO', 'CONFIRMADO', 'LISTO'];
const c = (n) => Math.round(Number(n ?? 0) * 100);
const s = (centimos) => centimos / 100;

const INCLUIR = {
  mesas: { include: { mesa: { select: { numero: true } } } },
  mozo: { select: { id: true, nombres: true } },
  items: { where: { anulado: false }, include: { producto: { select: { nombre: true } }, pagoItems: { include: { pago: true } } }, orderBy: { id: 'asc' } },
  pagos: { where: { estado: 'APROBADO' }, include: { comprobante: true, items: true }, orderBy: { id: 'asc' } },
  comandas: true,
};

function aDto(p) {
  const pagado = p.pagos.reduce((t, pg) => t + c(pg.monto), 0);
  return {
    codigo: p.codigo,
    canal: p.canal,
    estado: p.estado,
    mesas: p.mesas.map((m) => m.mesa.numero).sort((a, b) => a - b),
    mozo: p.mozo,
    cuentaSolicitadaAt: p.cuentaSolicitadaAt,
    createdAt: p.createdAt,
    total: s(c(p.total)),
    pagado: s(pagado),
    saldo: s(c(p.total) - pagado),
    items: p.items.map((i) => {
      const cubiertas = i.pagoItems.filter((pi) => pi.pago.estado === 'APROBADO').reduce((t, pi) => t + pi.cantidad, 0);
      return {
        id: i.id,
        nombre: i.producto.nombre,
        cantidad: i.cantidad,
        precioUnitario: Number(i.precioUnitario),
        subtotal: s(c(i.precioUnitario) * i.cantidad),
        corte: i.corte,
        pendientes: Math.max(i.cantidad - cubiertas, 0),
      };
    }),
    pagos: p.pagos.map((pg) => ({
      id: pg.id,
      metodo: pg.metodo,
      monto: Number(pg.monto),
      recibido: pg.recibido == null ? null : Number(pg.recibido),
      vuelto: pg.vuelto == null ? null : Number(pg.vuelto),
      etiqueta: pg.etiqueta,
      referencia: pg.referencia,
      createdAt: pg.createdAt,
      comprobante: pg.comprobante ? comprobantes.aDto(pg.comprobante) : null,
    })),
    comandas: p.comandas.map((cm) => ({ id: cm.id, numero: cm.numero, estado: cm.estado })),
  };
}

async function bloquear(tx, codigo) {
  const encontrado = await tx.pedido.findUnique({ where: { codigo }, select: { id: true } });
  if (!encontrado) throw new ErrorHttp(404, 'Pedido no encontrado');
  await tx.$queryRaw`SELECT id FROM pedido WHERE id = ${encontrado.id} FOR UPDATE`;
  return tx.pedido.findUnique({ where: { id: encontrado.id }, include: INCLUIR });
}

// Cuentas por cobrar: mesas con consumo (primero las que pidieron la cuenta)
async function cuentasPendientes() {
  const pedidos = await prisma.pedido.findMany({
    where: { canal: 'SALON', estado: { in: ABIERTOS_SALON }, items: { some: { anulado: false } } },
    include: INCLUIR,
  });
  return pedidos
    .map(aDto)
    .sort((a, b) => (b.cuentaSolicitadaAt ? 1 : 0) - (a.cuentaSolicitadaAt ? 1 : 0) || new Date(a.createdAt) - new Date(b.createdAt));
}

async function detalle(codigo) {
  const p = await prisma.pedido.findUnique({ where: { codigo }, include: INCLUIR });
  if (!p || p.canal === 'WEB') throw new ErrorHttp(404, 'Cuenta no encontrada');
  return aDto(p);
}

// Valida y registra una lista de pagos sobre un pedido bloqueado. Devuelve los comprobantes emitidos.
async function aplicarPagos(tx, pedido, pagos, { sesionId, usuario }) {
  const dto = aDto(pedido);
  const totalPagos = pagos.reduce((t, p) => t + c(p.monto), 0);
  if (totalPagos > c(dto.saldo)) throw new ErrorHttp(400, `Los pagos (S/ ${s(totalPagos).toFixed(2)}) superan el saldo (S/ ${dto.saldo.toFixed(2)})`);

  // División por ítems: no se puede pagar dos veces la misma unidad
  const pendientes = new Map(dto.items.map((i) => [i.id, i.pendientes]));
  for (const p of pagos) {
    for (const it of p.items ?? []) {
      const quedan = pendientes.get(it.pedidoItemId);
      if (quedan === undefined) throw new ErrorHttp(400, 'Un ítem no pertenece a esta cuenta');
      if (it.cantidad > quedan) throw new ErrorHttp(400, 'Hay ítems asignados más veces de las que se pidieron');
      pendientes.set(it.pedidoItemId, quedan - it.cantidad);
    }
  }

  const emitidos = [];
  for (const p of pagos) {
    if (p.metodo === 'EFECTIVO' && p.recibido != null && c(p.recibido) < c(p.monto)) {
      throw new ErrorHttp(400, `El efectivo recibido no alcanza para ${p.etiqueta ?? 'el pago'}`);
    }
    const vuelto = p.metodo === 'EFECTIVO' && p.recibido != null ? s(c(p.recibido) - c(p.monto)) : null;
    const pago = await tx.pago.create({
      data: {
        pedidoId: pedido.id,
        sesionCajaId: sesionId,
        usuarioId: usuario.id,
        metodo: p.metodo,
        estado: 'APROBADO',
        monto: p.monto,
        recibido: p.metodo === 'EFECTIVO' ? (p.recibido ?? p.monto) : null,
        vuelto: p.metodo === 'EFECTIVO' ? (vuelto ?? 0) : null,
        etiqueta: p.etiqueta || null,
        referencia: p.referencia || null,
        items: p.items?.length ? { create: p.items.map((it) => ({ pedidoItemId: it.pedidoItemId, cantidad: it.cantidad })) } : undefined,
      },
    });
    const comprobante = await comprobantes.emitir(tx, { pedidoId: pedido.id, pagoId: pago.id, monto: p.monto, datos: p.comprobante });
    emitidos.push({ pago: { id: pago.id, metodo: pago.metodo, monto: Number(pago.monto), vuelto, etiqueta: pago.etiqueta }, comprobante: comprobantes.aDto(comprobante) });
  }

  const saldo = c(dto.saldo) - totalPagos;
  return { emitidos, saldo: s(saldo) };
}

// Cobra todo o parte de una cuenta de mesa. Con saldo cero la mesa queda libre.
async function cobrar(codigo, pagos, usuario) {
  const sesion = await exigirSesionAbierta();
  const resultado = await prisma.$transaction(async (tx) => {
    const pedido = await bloquear(tx, codigo);
    if (pedido.canal !== 'SALON') throw new ErrorHttp(404, 'Cuenta de mesa no encontrada');
    if (!ABIERTOS_SALON.includes(pedido.estado)) throw new ErrorHttp(409, 'Esta cuenta ya está cerrada');

    const { emitidos, saldo } = await aplicarPagos(tx, pedido, pagos, { sesionId: sesion.id, usuario });
    if (saldo === 0) {
      await tx.pedido.update({ where: { id: pedido.id }, data: { estado: 'PAGADO', cerradoAt: new Date(), cuentaSolicitadaAt: null } });
    }
    await registrarAuditoria({ usuarioId: usuario.id, entidad: 'pedido', entidadId: pedido.id, accion: 'COBRAR', datos: { pagos: emitidos.map((e) => e.pago), saldo } }, tx);
    return { emitidos, cerrada: saldo === 0 };
  });

  emitir('salon', 'mesa:actualizada', { pedido: codigo });
  emitir('caja', 'caja:actualizada', { pedido: codigo });
  return { ...(await detalle(codigo)), emitidos: resultado.emitidos, cerrada: resultado.cerrada };
}

// Venta para llevar en caja: pedido, stock, comanda y pago en una sola operación
async function ventaMostrador({ items, pagos, nota }, usuario) {
  const sesion = await exigirSesionAbierta();
  const fecha = hoyLima();
  const ids = [...new Set(items.map((i) => i.productoId))];
  const productos = new Map((await prisma.producto.findMany({ where: { id: { in: ids }, activo: true } })).map((p) => [p.id, p]));
  for (const i of items) {
    const p = productos.get(i.productoId);
    if (!p) throw new ErrorHttp(400, 'Uno de los productos ya no está disponible');
    if (p.anticipacionDias > 0) throw new ErrorHttp(400, `"${p.nombre}" es solo por encargo`);
    if (i.corte && !p.admiteCorte) throw new ErrorHttp(400, `"${p.nombre}" no admite preferencia de corte`);
  }
  const total = items.reduce((t, i) => t + c(productos.get(i.productoId).precio) * i.cantidad, 0);
  if (pagos.reduce((t, p) => t + c(p.monto), 0) !== total) throw new ErrorHttp(400, `Los pagos deben sumar S/ ${s(total).toFixed(2)}`);

  const resultado = await prisma.$transaction(async (tx) => {
    for (const i of items) await descontarStock(tx, { productoId: i.productoId, fecha, cantidad: i.cantidad });

    const creado = await tx.pedido.create({
      data: { codigo: codigoPedido(), canal: 'MOSTRADOR', estado: 'ABIERTO', mozoId: usuario.id, total: s(total), nota: nota || null },
    });
    const comanda = await tx.comanda.create({ data: { pedidoId: creado.id, numero: await siguienteNumeroComanda(tx) } });
    await tx.pedidoItem.createMany({
      data: items.map((i) => ({
        pedidoId: creado.id,
        comandaId: comanda.id,
        productoId: i.productoId,
        cantidad: i.cantidad,
        precioUnitario: productos.get(i.productoId).precio,
        corte: i.corte ?? null,
        nota: i.nota || null,
      })),
    });

    const pedido = await tx.pedido.findUnique({ where: { id: creado.id }, include: INCLUIR });
    const { emitidos } = await aplicarPagos(tx, pedido, pagos, { sesionId: sesion.id, usuario });
    await tx.pedido.update({ where: { id: creado.id }, data: { estado: 'PAGADO', cerradoAt: new Date() } });
    return { codigo: creado.codigo, numeroComanda: comanda.numero, emitidos };
  });

  emitir('cocina', 'comanda:nueva', { pedido: resultado.codigo, comanda: resultado.numeroComanda, canal: 'MOSTRADOR' });
  emitir('publico', 'stock:actualizado', { fecha });
  emitir('caja', 'caja:actualizada', {});
  return { ...(await detalle(resultado.codigo)), emitidos: resultado.emitidos };
}

// Pedidos para llevar del día que cocina aún no entregó
async function mostradorPendientes() {
  const { desde } = rangoHoy();
  const pedidos = await prisma.pedido.findMany({
    where: { canal: 'MOSTRADOR', estado: 'PAGADO', createdAt: { gte: desde }, comandas: { some: { estado: { in: ['NUEVA', 'EN_PREPARACION', 'LISTA'] } } } },
    include: INCLUIR,
    orderBy: { createdAt: 'asc' },
  });
  return pedidos.map(aDto);
}

async function entregarMostrador(codigo, usuario) {
  const p = await prisma.pedido.findUnique({ where: { codigo }, include: { comandas: true } });
  if (!p || p.canal !== 'MOSTRADOR') throw new ErrorHttp(404, 'Pedido para llevar no encontrado');
  const pendientes = p.comandas.filter((cm) => ['NUEVA', 'EN_PREPARACION'].includes(cm.estado));
  if (pendientes.length) throw new ErrorHttp(409, 'Cocina aún no termina este pedido');
  await prisma.comanda.updateMany({ where: { pedidoId: p.id, estado: 'LISTA' }, data: { estado: 'ENTREGADA', entregadaAt: new Date() } });
  await registrarAuditoria({ usuarioId: usuario.id, entidad: 'pedido', entidadId: p.id, accion: 'ENTREGAR_MOSTRADOR' });
  emitir('cocina', 'comanda:actualizada', { pedido: codigo });
  emitir('caja', 'caja:actualizada', {});
  return detalle(codigo);
}

module.exports = { cuentasPendientes, detalle, cobrar, ventaMostrador, mostradorPendientes, entregarMostrador };
