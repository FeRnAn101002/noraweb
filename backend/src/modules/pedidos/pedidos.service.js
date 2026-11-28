// Pedidos anticipados por web (CU04, CU06) y ciclo de vida de la reserva de stock (RF04, RN04, RN06, RN07).
// Para hoy se vende contra la producción; para otros días, contra el cupo de preventa (opcional) o como
// solicitud que el negocio aprueba antes de cobrarla (solicitudes.service.js).
const prisma = require('../../lib/prisma');
const { ErrorHttp } = require('../../lib/errores');
const { obtenerConfig } = require('../../lib/configuracion');
const { registrarAuditoria } = require('../../lib/auditoria');
const { codigoPedido } = require('../../lib/codigos');
const { hoyLima, minutosAhoraLima, instanteLima } = require('../../lib/fechas');
const { emitir } = require('../../sockets');
const { reservarStock, liberarReserva, devolverStock, reducirCupo } = require('../stock/inventario');
const { pasarelaActiva, PASARELAS } = require('../pagos/pasarelas');
const { REGLAS_POR_DEFECTO, HORARIO_POR_DEFECTO, horariosDisponibles, validarRecojo, puedeCancelarConDevolucion } = require('./reglas');
const correos = require('./correos');

const INCLUIR = { items: { include: { producto: true } }, pagos: { orderBy: { id: 'desc' } }, comandas: true };

async function reglasNegocio() {
  const [reglas, negocio] = await Promise.all([
    obtenerConfig('reglas.pedidos', REGLAS_POR_DEFECTO),
    obtenerConfig('negocio', { horario: HORARIO_POR_DEFECTO }),
  ]);
  return { reglas, horario: { ...HORARIO_POR_DEFECTO, ...negocio.horario } };
}

// Fecha (AAAA-MM-DD en Lima) a la que pertenece el stock del pedido
const fechaStock = (pedido) => hoyLima(pedido.fechaRecojo);

function aDto(pedido, reglas = REGLAS_POR_DEFECTO) {
  const pagado = ['CONFIRMADO', 'LISTO', 'ENTREGADO'].includes(pedido.estado);
  const enCocina = pedido.comandas?.some((c) => ['LISTA', 'ENTREGADA'].includes(c.estado));
  const cancelable =
    pedido.estado === 'SOLICITADO' ||
    pedido.estado === 'PENDIENTE_PAGO' ||
    (pedido.estado === 'CONFIRMADO' && !enCocina && puedeCancelarConDevolucion({ fechaRecojo: pedido.fechaRecojo, ahora: new Date(), reglas }));

  return {
    codigo: pedido.codigo,
    canal: pedido.canal,
    estado: pedido.estado,
    fechaRecojo: pedido.fechaRecojo,
    codigoRecojo: pagado ? pedido.codigoRecojo : null,
    reservaExpiraAt: pedido.estado === 'PENDIENTE_PAGO' ? pedido.reservaExpiraAt : null,
    aprobadoAt: pedido.aprobadoAt ?? null,
    total: Number(pedido.total),
    nota: pedido.nota,
    datosComprobante: pedido.datosComprobante,
    motivoCancelacion: pedido.motivoCancelacion,
    cancelable,
    items: pedido.items.map((i) => ({
      productoId: i.productoId,
      nombre: i.producto.nombre,
      cantidad: i.cantidad,
      precioUnitario: Number(i.precioUnitario),
      subtotal: Number(i.precioUnitario) * i.cantidad,
      corte: i.corte,
      nota: i.nota,
    })),
    pago: pedido.pagos?.[0]
      ? {
          estado: pedido.pagos[0].estado,
          metodo: pedido.pagos[0].metodo,
          referencia: pedido.pagos[0].metodo === 'YAPE' ? pedido.pagos[0].referencia : null,
          reportadoAt: pedido.pagos[0].reportadoAt,
          observacion: pedido.pagos[0].observacion,
        }
      : null,
    createdAt: pedido.createdAt,
  };
}

// Bloquea la fila del pedido dentro de la transacción (evita carreras entre IPN, retorno y vencimiento)
async function bloquearPedido(tx, id) {
  await tx.$queryRaw`SELECT id FROM pedido WHERE id = ${id} FOR UPDATE`;
  return tx.pedido.findUnique({ where: { id }, include: INCLUIR });
}

// Cancela un pedido aún no pagado y libera su reserva
async function cancelarPendiente(tx, pedido, motivo, estadoPago = 'RECHAZADO') {
  for (const item of pedido.items) {
    const mov = { productoId: item.productoId, fecha: fechaStock(pedido), cantidad: item.cantidad };
    if (pedido.estado !== 'SOLICITADO') await liberarReserva(tx, mov);
    if (pedido.aprobadoAt) await reducirCupo(tx, mov);
  }
  await tx.pago.updateMany({ where: { pedidoId: pedido.id, estado: 'PENDIENTE' }, data: { estado: estadoPago } });
  await tx.pedido.update({
    where: { id: pedido.id },
    data: { estado: 'CANCELADO', motivoCancelacion: motivo, reservaExpiraAt: null, cerradoAt: new Date() },
  });
}

async function horarios(fecha) {
  const { reglas, horario } = await reglasNegocio();
  return { fecha, ...horariosDisponibles({ fecha, hoy: hoyLima(), minutosAhora: minutosAhoraLima(), reglas, horario }) };
}

async function crearSesionPago(pedido, cliente) {
  try {
    return await pasarelaActiva().crearSesion({ pedido, cliente });
  } catch (err) {
    // Sin sesión de pago no tiene sentido retener el stock
    await prisma.$transaction(async (tx) => {
      const p = await bloquearPedido(tx, pedido.id);
      if (p.estado === 'PENDIENTE_PAGO') await cancelarPendiente(tx, p, 'No se pudo iniciar el pago');
    });
    emitir('publico', 'stock:actualizado', { fecha: fechaStock(pedido) });
    throw err;
  }
}

// CU04: registra el pedido "Pendiente de pago", reserva el stock 10 minutos (RN06) y abre la sesión de pago.
// Para otro día sin cupo suficiente lo registra como "Solicitado", sin reserva ni cobro (RN04).
async function crearPedidoWeb(usuario, { fecha, hora, items, comprobante, nota }) {
  const { reglas, horario } = await reglasNegocio();
  const metodo = pasarelaActiva().metodo ?? 'PASARELA';
  const cliente = await prisma.usuario.findUnique({ where: { id: usuario.id } });

  const ids = [...new Set(items.map((i) => i.productoId))];
  const productos = await prisma.producto.findMany({ where: { id: { in: ids }, activo: true } });
  const porId = new Map(productos.map((p) => [p.id, p]));
  for (const i of items) {
    const p = porId.get(i.productoId);
    if (!p) throw new ErrorHttp(400, 'Uno de los productos ya no está disponible. Revisa tu carrito');
    if (i.corte && !p.admiteCorte) throw new ErrorHttp(400, `"${p.nombre}" no admite preferencia de corte`);
  }

  const error = validarRecojo({ fecha, hora, hoy: hoyLima(), minutosAhora: minutosAhoraLima(), productos, reglas, horario });
  if (error) throw new ErrorHttp(400, error);

  const total = items.reduce((t, i) => t + Number(porId.get(i.productoId).precio) * i.cantidad, 0);
  const fechaRecojo = instanteLima(fecha, hora);
  const datos = { usuario, fecha, items, comprobante, nota, porId, total, fechaRecojo, metodo, reglas };

  let pedido;
  try {
    pedido = await prisma.$transaction((tx) => registrarConReserva(tx, datos));
  } catch (err) {
    // Hoy solo se vende lo producido; otro día sin cupo suficiente pasa a ser una solicitud
    if (err.status !== 409 || fecha === hoyLima()) throw err;
    const solicitud = await prisma.pedido.create({ data: datosPedido(datos, 'SOLICITADO'), include: INCLUIR });
    emitir('caja', 'solicitud:nueva', { pedido: solicitud.codigo });
    return { pedido: aDto(solicitud, reglas), pago: null };
  }

  emitir('publico', 'stock:actualizado', { fecha });
  const sesion = await crearSesionPago(pedido, cliente);
  return { pedido: aDto(pedido, reglas), pago: sesion };
}

function datosPedido({ usuario, items, comprobante, nota, porId, total, fechaRecojo, metodo, reglas }, estado) {
  const monto = Math.round(total * 100) / 100;
  return {
    codigo: codigoPedido(),
    canal: 'WEB',
    estado,
    clienteId: usuario.id,
    fechaRecojo,
    reservaExpiraAt: estado === 'PENDIENTE_PAGO' ? new Date(Date.now() + reglas.minutosReservaPago * 60_000) : null,
    total: monto,
    nota: nota || null,
    datosComprobante: comprobante ?? { tipo: 'BOLETA' },
    items: {
      create: items.map((i) => ({
        productoId: i.productoId,
        cantidad: i.cantidad,
        precioUnitario: porId.get(i.productoId).precio, // el precio siempre sale de la BD
        corte: i.corte ?? null,
        nota: i.nota || null,
      })),
    },
    // La solicitud no tiene pago todavía: se crea al aprobarla
    ...(estado === 'PENDIENTE_PAGO' && { pagos: { create: { metodo, estado: 'PENDIENTE', monto, usuarioId: usuario.id } } }),
  };
}

async function registrarConReserva(tx, datos) {
  const { usuario, fecha, items } = datos;
  // Un cliente no acapara stock: su pedido anterior sin pagar se cancela (no los aprobados por el negocio)
  const anteriores = await tx.pedido.findMany({
    where: { clienteId: usuario.id, canal: 'WEB', estado: 'PENDIENTE_PAGO', aprobadoAt: null },
    select: { id: true },
  });
  for (const { id } of anteriores) {
    const p = await bloquearPedido(tx, id);
    if (p.estado === 'PENDIENTE_PAGO') await cancelarPendiente(tx, p, 'Reemplazado por un pedido nuevo');
  }

  const creado = await tx.pedido.create({ data: datosPedido(datos, 'PENDIENTE_PAGO'), include: INCLUIR });
  for (const i of items) await reservarStock(tx, { productoId: i.productoId, fecha, cantidad: i.cantidad });
  return creado;
}

async function buscarDelCliente(usuario, codigo) {
  const pedido = await prisma.pedido.findUnique({ where: { codigo }, include: INCLUIR });
  const esPersonal = ['ADMIN', 'CAJERO'].includes(usuario.rol);
  if (!pedido || (!esPersonal && pedido.clienteId !== usuario.id)) throw new ErrorHttp(404, 'Pedido no encontrado');
  return pedido;
}

// Otro intento de pago dentro de los 10 minutos de reserva
async function reintentarPago(usuario, codigo) {
  const pedido = await buscarDelCliente(usuario, codigo);
  if (pedido.estado !== 'PENDIENTE_PAGO' || pedido.reservaExpiraAt < new Date()) {
    throw new ErrorHttp(409, 'El tiempo para pagar este pedido terminó. Vuelve a armar tu pedido');
  }
  await prisma.$transaction([
    prisma.pago.updateMany({ where: { pedidoId: pedido.id, estado: 'PENDIENTE' }, data: { estado: 'RECHAZADO' } }),
    prisma.pago.create({
      data: { pedidoId: pedido.id, metodo: pasarelaActiva().metodo ?? 'PASARELA', estado: 'PENDIENTE', monto: pedido.total, usuarioId: usuario.id },
    }),
  ]);
  const cliente = await prisma.usuario.findUnique({ where: { id: pedido.clienteId } });
  return { pedido: aDto(pedido), pago: await crearSesionPago(pedido, cliente) };
}

async function listarMios(usuario) {
  const pedidos = await prisma.pedido.findMany({
    where: { clienteId: usuario.id, canal: 'WEB' },
    include: INCLUIR,
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  const { reglas } = await reglasNegocio();
  return pedidos.map((p) => aDto(p, reglas));
}

async function detalle(usuario, codigo) {
  const { reglas } = await reglasNegocio();
  return aDto(await buscarDelCliente(usuario, codigo), reglas);
}

// CU06 3a / RN07: cancelación por el cliente
async function cancelar(usuario, codigo) {
  const encontrado = await buscarDelCliente(usuario, codigo);
  const { reglas } = await reglasNegocio();
  let pagoAReembolsar = null;

  const pedido = await prisma.$transaction(async (tx) => {
    const p = await bloquearPedido(tx, encontrado.id);
    if (p.estado === 'SOLICITADO') {
      await cancelarPendiente(tx, p, 'Cancelado por el cliente antes de la aprobación');
      return p;
    }
    if (p.estado === 'PENDIENTE_PAGO') {
      await cancelarPendiente(tx, p, 'Cancelado por el cliente antes de pagar');
      return p;
    }
    if (p.estado === 'VERIFICANDO_PAGO') {
      throw new ErrorHttp(409, 'Estamos verificando tu pago Yape. Si necesitas cancelar, escríbenos por WhatsApp');
    }
    if (p.estado !== 'CONFIRMADO' || !aDto(p, reglas).cancelable) {
      throw new ErrorHttp(409, `Solo puedes cancelar con devolución hasta ${reglas.horasCancelacionConDevolucion} horas antes del recojo`);
    }
    for (const item of p.items) {
      const mov = { productoId: item.productoId, fecha: fechaStock(p), cantidad: item.cantidad };
      await devolverStock(tx, mov);
      if (p.aprobadoAt) await reducirCupo(tx, mov); // el negocio ya no tiene que producirlo
    }
    await tx.comanda.updateMany({ where: { pedidoId: p.id, estado: { in: ['NUEVA', 'EN_PREPARACION'] } }, data: { estado: 'ANULADA' } });
    await tx.pedido.update({
      where: { id: p.id },
      data: { estado: 'CANCELADO', motivoCancelacion: 'Cancelado por el cliente', cerradoAt: new Date() },
    });
    pagoAReembolsar = p.pagos.find((pg) => pg.estado === 'APROBADO') ?? null;
    return p;
  });

  let reembolsado = false;
  if (pagoAReembolsar) {
    try {
      // Yape no se devuelve por sistema: queda pendiente para hacerlo desde la app del negocio
      const pasarela = pagoAReembolsar.metodo === 'YAPE' ? PASARELAS.yape : pasarelaActiva();
      await pasarela.reembolsar({ transaccionId: pagoAReembolsar.referencia, monto: pagoAReembolsar.monto });
      await prisma.pago.update({ where: { id: pagoAReembolsar.id }, data: { estado: 'REEMBOLSADO' } });
      reembolsado = true;
    } catch (err) {
      console.error('No se pudo reembolsar automáticamente', pedido.codigo, err.message);
      await registrarAuditoria({ usuarioId: usuario.id, entidad: 'pedido', entidadId: pedido.id, accion: 'REEMBOLSO_PENDIENTE', motivo: err.message });
    }
    emitir('cocina', 'comanda:anulada', { pedido: pedido.codigo });
    correos.enviarCancelacion(pedido, await prisma.usuario.findUnique({ where: { id: pedido.clienteId } }), reembolsado).catch(() => {});
  }

  emitir('publico', 'stock:actualizado', { fecha: fechaStock(pedido) });
  return { ...(await detalle(usuario, codigo)), reembolsado };
}

// RN06: tarea programada que libera las reservas cuyo plazo de pago venció.
// RN04: también cierra las solicitudes cuya hora de recojo llegó sin que el negocio las revisara.
async function liberarReservasVencidas(ahora = new Date()) {
  const sinRevisar = await prisma.pedido.findMany({ where: { estado: 'SOLICITADO', fechaRecojo: { lte: ahora } }, select: { id: true } });
  for (const { id } of sinRevisar) {
    await prisma.$transaction(async (tx) => {
      const p = await bloquearPedido(tx, id);
      if (p.estado === 'SOLICITADO') await cancelarPendiente(tx, p, 'El negocio no alcanzó a revisar la solicitud a tiempo');
    });
  }

  const vencidos = await prisma.pedido.findMany({
    where: { estado: 'PENDIENTE_PAGO', reservaExpiraAt: { lt: ahora } },
    select: { id: true },
  });
  const fechas = new Set();
  for (const { id } of vencidos) {
    await prisma.$transaction(async (tx) => {
      const p = await bloquearPedido(tx, id);
      if (p.estado !== 'PENDIENTE_PAGO' || p.reservaExpiraAt >= ahora) return;
      const motivo = p.aprobadoAt ? 'Venció el plazo para pagar el pedido aprobado' : 'Venció el tiempo para pagar (10 minutos)';
      await cancelarPendiente(tx, p, motivo, 'EXPIRADO');
      fechas.add(fechaStock(p));
    });
  }
  fechas.forEach((fecha) => emitir('publico', 'stock:actualizado', { fecha }));
  return vencidos.length;
}

module.exports = {
  INCLUIR,
  reglasNegocio,
  aDto,
  bloquearPedido,
  cancelarPendiente,
  fechaStock,
  horarios,
  crearPedidoWeb,
  reintentarPago,
  listarMios,
  detalle,
  cancelar,
  liberarReservasVencidas,
  buscarDelCliente,
};
