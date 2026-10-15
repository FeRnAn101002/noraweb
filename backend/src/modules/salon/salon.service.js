// Atención en salón (CU07 Gestionar mesas, CU08 Registrar pedido en salón; RF10, RF11, RF12, RF17; RN10, RN11).
// Una mesa está ocupada mientras tenga un pedido de salón abierto; las mesas unidas comparten un solo pedido.
const { Prisma } = require('@prisma/client');
const prisma = require('../../lib/prisma');
const { ErrorHttp } = require('../../lib/errores');
const { registrarAuditoria } = require('../../lib/auditoria');
const { codigoPedido } = require('../../lib/codigos');
const { hoyLima } = require('../../lib/fechas');
const { emitir } = require('../../sockets');
const { descontarStock, devolverStock } = require('../stock/inventario');
const { siguienteNumeroComanda } = require('../cocina/comandas');

// Estados de un pedido de salón que mantienen la mesa ocupada
const ABIERTOS = ['ABIERTO', 'CONFIRMADO', 'LISTO'];

const INCLUIR = {
  mesas: { include: { mesa: true } },
  mozo: { select: { id: true, nombres: true } },
  items: { include: { producto: { select: { id: true, nombre: true, admiteCorte: true } } }, orderBy: { id: 'asc' } },
  comandas: { orderBy: { id: 'asc' } },
};

function avisarSalon(evento, datos) {
  emitir('salon', evento, datos);
  emitir('caja', evento, datos);
}

function aDto(p) {
  return {
    codigo: p.codigo,
    estado: p.estado,
    mesas: p.mesas.map((m) => m.mesa.numero).sort((a, b) => a - b),
    mozo: p.mozo,
    comensales: p.comensales,
    total: Number(p.total),
    cuentaSolicitadaAt: p.cuentaSolicitadaAt,
    createdAt: p.createdAt,
    comandas: p.comandas.map((c) => ({
      id: c.id,
      numero: c.numero,
      estado: c.estado,
      createdAt: c.createdAt,
      listaAt: c.listaAt,
      items: p.items
        .filter((i) => i.comandaId === c.id)
        .map((i) => ({
          id: i.id,
          productoId: i.productoId,
          nombre: i.producto.nombre,
          admiteCorte: i.producto.admiteCorte,
          cantidad: i.cantidad,
          precioUnitario: Number(i.precioUnitario),
          corte: i.corte,
          nota: i.nota,
          anulado: i.anulado,
        })),
    })),
  };
}

async function bloquearPedido(tx, codigo) {
  const encontrado = await tx.pedido.findUnique({ where: { codigo }, select: { id: true } });
  if (!encontrado) throw new ErrorHttp(404, 'Pedido no encontrado');
  await tx.$queryRaw`SELECT id FROM pedido WHERE id = ${encontrado.id} FOR UPDATE`;
  const p = await tx.pedido.findUnique({ where: { id: encontrado.id }, include: INCLUIR });
  if (p.canal !== 'SALON') throw new ErrorHttp(404, 'Pedido de salón no encontrado');
  return p;
}

function exigirAbierto(p) {
  if (!ABIERTOS.includes(p.estado)) throw new ErrorHttp(409, `El pedido de las mesas ${aDto(p).mesas.join('+')} ya está cerrado`);
}

// Bloquea las mesas y verifica que estén libres (evita que dos mozos tomen la misma mesa a la vez)
async function bloquearMesasLibres(tx, mesaIds) {
  const mesas = await tx.$queryRaw`SELECT id, numero, activo FROM mesa WHERE id IN (${Prisma.join(mesaIds)}) FOR UPDATE`;
  if (mesas.length !== mesaIds.length || mesas.some((m) => !m.activo)) throw new ErrorHttp(400, 'Alguna mesa no existe o está desactivada');

  const ocupadas = await tx.pedidoMesa.findMany({
    where: { mesaId: { in: mesaIds }, pedido: { canal: 'SALON', estado: { in: ABIERTOS } } },
    include: { mesa: true },
  });
  if (ocupadas.length) {
    const numeros = ocupadas.map((o) => o.mesa.numero).join(', ');
    throw new ErrorHttp(409, `La mesa ${numeros} ya está ocupada`);
  }
  return mesas;
}

// Plano de mesas con su estado (CU07)
async function plano() {
  const [mesas, abiertos] = await Promise.all([
    prisma.mesa.findMany({ where: { activo: true }, orderBy: { numero: 'asc' } }),
    prisma.pedido.findMany({ where: { canal: 'SALON', estado: { in: ABIERTOS } }, include: INCLUIR }),
  ]);

  const porMesa = new Map();
  for (const p of abiertos) for (const m of p.mesas) porMesa.set(m.mesaId, p);

  return mesas.map((mesa) => {
    const p = porMesa.get(mesa.id);
    if (!p) return { id: mesa.id, numero: mesa.numero, capacidad: mesa.capacidad, zona: mesa.zona, estado: 'LIBRE', pedido: null };
    const listas = p.comandas.filter((c) => c.estado === 'LISTA').length;
    const enCocina = p.comandas.filter((c) => ['NUEVA', 'EN_PREPARACION'].includes(c.estado)).length;
    return {
      id: mesa.id,
      numero: mesa.numero,
      capacidad: mesa.capacidad,
      zona: mesa.zona,
      estado: p.cuentaSolicitadaAt ? 'CUENTA' : listas ? 'PLATOS_LISTOS' : 'OCUPADA',
      pedido: {
        codigo: p.codigo,
        mesas: aDto(p).mesas,
        mozo: p.mozo,
        total: Number(p.total),
        desde: p.createdAt,
        comandasEnCocina: enCocina,
        comandasListas: listas,
      },
    };
  });
}

async function abrir({ mesaIds, comensales }, usuario) {
  const ids = [...new Set(mesaIds)];
  const pedido = await prisma.$transaction(async (tx) => {
    await bloquearMesasLibres(tx, ids);
    const p = await tx.pedido.create({
      data: {
        codigo: codigoPedido(),
        canal: 'SALON',
        estado: 'ABIERTO',
        mozoId: usuario.id,
        comensales: comensales ?? null,
        mesas: { create: ids.map((mesaId) => ({ mesaId })) },
      },
      include: INCLUIR,
    });
    if (ids.length > 1) {
      await registrarAuditoria({ usuarioId: usuario.id, entidad: 'pedido', entidadId: p.id, accion: 'UNIR_MESAS', datos: { mesas: aDto(p).mesas } }, tx);
    }
    return p;
  });
  avisarSalon('mesa:actualizada', { pedido: pedido.codigo });
  return aDto(pedido);
}

async function detalle(codigo) {
  const p = await prisma.pedido.findUnique({ where: { codigo }, include: INCLUIR });
  if (!p || p.canal !== 'SALON') throw new ErrorHttp(404, 'Pedido de salón no encontrado');
  return aDto(p);
}

// RN11: unir otra mesa libre al pedido (comparten una sola cuenta)
async function unirMesa(codigo, mesaId, usuario) {
  const p = await prisma.$transaction(async (tx) => {
    const pedido = await bloquearPedido(tx, codigo);
    exigirAbierto(pedido);
    await bloquearMesasLibres(tx, [mesaId]);
    await tx.pedidoMesa.create({ data: { pedidoId: pedido.id, mesaId } });
    await registrarAuditoria({ usuarioId: usuario.id, entidad: 'pedido', entidadId: pedido.id, accion: 'UNIR_MESAS', datos: { mesaId } }, tx);
    return tx.pedido.findUnique({ where: { id: pedido.id }, include: INCLUIR });
  });
  avisarSalon('mesa:actualizada', { pedido: codigo });
  return aDto(p);
}

// Separa una mesa del grupo (debe quedar al menos una)
async function quitarMesa(codigo, mesaId, usuario) {
  const p = await prisma.$transaction(async (tx) => {
    const pedido = await bloquearPedido(tx, codigo);
    exigirAbierto(pedido);
    if (!pedido.mesas.some((m) => m.mesaId === mesaId)) throw new ErrorHttp(400, 'Esa mesa no pertenece al pedido');
    if (pedido.mesas.length === 1) throw new ErrorHttp(400, 'El pedido debe tener al menos una mesa');
    await tx.pedidoMesa.delete({ where: { pedidoId_mesaId: { pedidoId: pedido.id, mesaId } } });
    await registrarAuditoria({ usuarioId: usuario.id, entidad: 'pedido', entidadId: pedido.id, accion: 'SEPARAR_MESA', datos: { mesaId } }, tx);
    return tx.pedido.findUnique({ where: { id: pedido.id }, include: INCLUIR });
  });
  avisarSalon('mesa:actualizada', { pedido: codigo });
  return aDto(p);
}

// Cambia a los clientes de mesa (todas las mesas del pedido pasan a las nuevas)
async function mover(codigo, mesaIds, usuario) {
  const ids = [...new Set(mesaIds)];
  const p = await prisma.$transaction(async (tx) => {
    const pedido = await bloquearPedido(tx, codigo);
    exigirAbierto(pedido);
    const nuevas = ids.filter((id) => !pedido.mesas.some((m) => m.mesaId === id));
    if (nuevas.length) await bloquearMesasLibres(tx, nuevas);
    await tx.pedidoMesa.deleteMany({ where: { pedidoId: pedido.id } });
    await tx.pedidoMesa.createMany({ data: ids.map((mesaId) => ({ pedidoId: pedido.id, mesaId })) });
    await registrarAuditoria(
      { usuarioId: usuario.id, entidad: 'pedido', entidadId: pedido.id, accion: 'MOVER_MESA', datos: { antes: aDto(pedido).mesas, mesaIds: ids } },
      tx,
    );
    return tx.pedido.findUnique({ where: { id: pedido.id }, include: INCLUIR });
  });
  avisarSalon('mesa:actualizada', { pedido: codigo });
  emitir('cocina', 'comanda:actualizada', { pedido: codigo });
  return aDto(p);
}

// Libera la mesa si nadie pidió nada (los pedidos con consumo se cierran en caja al cobrar)
async function liberar(codigo, usuario) {
  await prisma.$transaction(async (tx) => {
    const pedido = await bloquearPedido(tx, codigo);
    exigirAbierto(pedido);
    if (pedido.items.some((i) => !i.anulado)) {
      throw new ErrorHttp(409, 'La mesa tiene consumo: se libera al cobrar la cuenta en caja');
    }
    await tx.pedido.update({
      where: { id: pedido.id },
      data: { estado: 'CANCELADO', motivoCancelacion: 'Mesa liberada sin consumo', cerradoAt: new Date() },
    });
    await registrarAuditoria({ usuarioId: usuario.id, entidad: 'pedido', entidadId: pedido.id, accion: 'LIBERAR_MESA' }, tx);
  });
  avisarSalon('mesa:actualizada', { pedido: codigo });
}

// RF11 + RF17: envía una ronda a cocina y descuenta el stock al instante
async function enviarComanda(codigo, items, usuario) {
  const fecha = hoyLima();
  const ids = [...new Set(items.map((i) => i.productoId))];
  const productos = new Map((await prisma.producto.findMany({ where: { id: { in: ids }, activo: true } })).map((p) => [p.id, p]));
  for (const i of items) {
    const p = productos.get(i.productoId);
    if (!p) throw new ErrorHttp(400, 'Uno de los productos ya no está disponible');
    if (p.anticipacionDias > 0) throw new ErrorHttp(400, `"${p.nombre}" es solo por encargo`);
    if (i.corte && !p.admiteCorte) throw new ErrorHttp(400, `"${p.nombre}" no admite preferencia de corte`);
  }

  const resultado = await prisma.$transaction(async (tx) => {
    const pedido = await bloquearPedido(tx, codigo);
    exigirAbierto(pedido);
    if (pedido.estado !== 'ABIERTO') await tx.pedido.update({ where: { id: pedido.id }, data: { estado: 'ABIERTO' } });

    for (const i of items) await descontarStock(tx, { productoId: i.productoId, fecha, cantidad: i.cantidad });

    const comanda = await tx.comanda.create({ data: { pedidoId: pedido.id, numero: await siguienteNumeroComanda(tx) } });
    await tx.pedidoItem.createMany({
      data: items.map((i) => ({
        pedidoId: pedido.id,
        comandaId: comanda.id,
        productoId: i.productoId,
        cantidad: i.cantidad,
        precioUnitario: productos.get(i.productoId).precio,
        corte: i.corte ?? null,
        nota: i.nota || null,
      })),
    });
    const agregado = items.reduce((t, i) => t + Number(productos.get(i.productoId).precio) * i.cantidad, 0);
    const p = await tx.pedido.update({
      where: { id: pedido.id },
      data: { total: { increment: Math.round(agregado * 100) / 100 }, cuentaSolicitadaAt: null },
      include: INCLUIR,
    });
    return { pedido: p, comanda };
  });

  emitir('cocina', 'comanda:nueva', { pedido: codigo, comanda: resultado.comanda.numero, canal: 'SALON' });
  emitir('publico', 'stock:actualizado', { fecha });
  avisarSalon('mesa:actualizada', { pedido: codigo });
  return aDto(resultado.pedido);
}

// RF12 / RN10: anular (total o parcialmente) un ítem con motivo. Si cocina aún no lo empezó, el stock vuelve.
async function anularItem(itemId, { cantidad, motivo }, usuario) {
  const resultado = await prisma.$transaction(async (tx) => {
    const item = await tx.pedidoItem.findUnique({ where: { id: itemId }, include: { pedido: true, comanda: true, producto: true } });
    if (!item || item.pedido.canal !== 'SALON') throw new ErrorHttp(404, 'Ítem no encontrado');
    const pedido = await bloquearPedido(tx, item.pedido.codigo);
    if (pedido.estado === 'PAGADO' && !['CAJERO', 'ADMIN'].includes(usuario.rol)) {
      throw new ErrorHttp(403, 'El pedido ya está pagado: solo caja o administración pueden modificarlo');
    }
    if (!['PAGADO', ...ABIERTOS].includes(pedido.estado)) throw new ErrorHttp(409, 'El pedido ya está cerrado');
    if (item.anulado) throw new ErrorHttp(409, 'Ese ítem ya está anulado');

    const n = cantidad ?? item.cantidad;
    if (n > item.cantidad) throw new ErrorHttp(400, `Solo hay ${item.cantidad} en ese ítem`);

    const sinEmpezar = !item.comanda || item.comanda.estado === 'NUEVA';
    if (sinEmpezar) await devolverStock(tx, { productoId: item.productoId, fecha: hoyLima(), cantidad: n });

    if (n === item.cantidad) {
      await tx.pedidoItem.update({ where: { id: item.id }, data: { anulado: true } });
    } else {
      await tx.pedidoItem.update({ where: { id: item.id }, data: { cantidad: item.cantidad - n } });
    }
    await tx.pedido.update({ where: { id: pedido.id }, data: { total: { decrement: Number(item.precioUnitario) * n } } });

    // Si la comanda quedó sin ítems, se anula
    if (item.comandaId) {
      const vivos = await tx.pedidoItem.count({ where: { comandaId: item.comandaId, anulado: false } });
      if (vivos === 0) await tx.comanda.update({ where: { id: item.comandaId }, data: { estado: 'ANULADA' } });
    }

    await registrarAuditoria(
      {
        usuarioId: usuario.id,
        entidad: 'pedido',
        entidadId: pedido.id,
        accion: 'ANULAR_ITEM',
        motivo,
        datos: { item: item.id, producto: item.producto.nombre, cantidad: n, stockDevuelto: sinEmpezar, comanda: item.comanda?.numero },
      },
      tx,
    );
    return { codigo: pedido.codigo, stockDevuelto: sinEmpezar };
  });

  emitir('cocina', 'comanda:actualizada', { pedido: resultado.codigo });
  if (resultado.stockDevuelto) emitir('publico', 'stock:actualizado', { fecha: hoyLima() });
  avisarSalon('mesa:actualizada', { pedido: resultado.codigo });
  return { ...(await detalle(resultado.codigo)), stockDevuelto: resultado.stockDevuelto };
}

// RF12: cambiar corte o nota mientras cocina no haya empezado
async function editarItem(itemId, { corte, nota, motivo }, usuario) {
  const codigo = await prisma.$transaction(async (tx) => {
    const item = await tx.pedidoItem.findUnique({ where: { id: itemId }, include: { pedido: true, comanda: true, producto: true } });
    if (!item || item.pedido.canal !== 'SALON') throw new ErrorHttp(404, 'Ítem no encontrado');
    const pedido = await bloquearPedido(tx, item.pedido.codigo);
    exigirAbierto(pedido);
    if (item.anulado) throw new ErrorHttp(409, 'Ese ítem está anulado');
    if (item.comanda && item.comanda.estado !== 'NUEVA') throw new ErrorHttp(409, 'Cocina ya empezó esa comanda: anula el ítem y pide uno nuevo');
    if (corte && !item.producto.admiteCorte) throw new ErrorHttp(400, `"${item.producto.nombre}" no admite preferencia de corte`);

    const cambios = {};
    if (corte !== undefined) cambios.corte = corte;
    if (nota !== undefined) cambios.nota = nota || null;
    await tx.pedidoItem.update({ where: { id: item.id }, data: cambios });
    await registrarAuditoria(
      {
        usuarioId: usuario.id,
        entidad: 'pedido',
        entidadId: pedido.id,
        accion: 'EDITAR_ITEM',
        motivo,
        datos: { item: item.id, antes: { corte: item.corte, nota: item.nota }, despues: cambios },
      },
      tx,
    );
    return pedido.codigo;
  });

  emitir('cocina', 'comanda:actualizada', { pedido: codigo });
  return detalle(codigo);
}

// El mozo confirma que sirvió en mesa lo que cocina marcó como listo
async function marcarServida(comandaId, usuario) {
  const comanda = await prisma.comanda.findUnique({ where: { id: comandaId }, include: { pedido: true } });
  if (!comanda || comanda.pedido.canal !== 'SALON') throw new ErrorHttp(404, 'Comanda no encontrada');
  if (comanda.estado !== 'LISTA') throw new ErrorHttp(409, 'Solo se puede servir una comanda que cocina marcó como lista');
  await prisma.comanda.update({ where: { id: comandaId }, data: { estado: 'ENTREGADA', entregadaAt: new Date() } });
  emitir('cocina', 'comanda:actualizada', { pedido: comanda.pedido.codigo });
  avisarSalon('mesa:actualizada', { pedido: comanda.pedido.codigo, mozo: usuario.id });
  return detalle(comanda.pedido.codigo);
}

// El mozo pide la cuenta: la mesa aparece en caja para cobrar (Sprint 4)
async function pedirCuenta(codigo, usuario) {
  const p = await prisma.$transaction(async (tx) => {
    const pedido = await bloquearPedido(tx, codigo);
    exigirAbierto(pedido);
    if (!pedido.items.some((i) => !i.anulado)) throw new ErrorHttp(409, 'La mesa no tiene consumo');
    return tx.pedido.update({ where: { id: pedido.id }, data: { cuentaSolicitadaAt: new Date() }, include: INCLUIR });
  });
  emitir('caja', 'cuenta:solicitada', { pedido: codigo, mesas: aDto(p).mesas, mozo: usuario.nombres });
  avisarSalon('mesa:actualizada', { pedido: codigo });
  return aDto(p);
}


module.exports = {
  ABIERTOS,
  plano,
  abrir,
  detalle,
  unirMesa,
  quitarMesa,
  mover,
  liberar,
  enviarComanda,
  anularItem,
  editarItem,
  marcarServida,
  pedirCuenta,
};
