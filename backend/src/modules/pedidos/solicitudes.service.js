// Solicitudes de pedido para otro día (RF04, RN04): el cliente pide sin pagar, el negocio la aprueba
// o la rechaza, y recién al aprobarla se separa el stock y corre el plazo para pagar con Yape.
const prisma = require('../../lib/prisma');
const { ErrorHttp } = require('../../lib/errores');
const { registrarAuditoria } = require('../../lib/auditoria');
const { emitir } = require('../../sockets');
const { ampliarCupo, reservarStock } = require('../stock/inventario');
const { pasarelaActiva } = require('../pagos/pasarelas');
const pedidos = require('./pedidos.service');
const correos = require('./correos');

const avisarCliente = (pedido) =>
  pedido.clienteId && emitir(`usuario:${pedido.clienteId}`, 'pedido:actualizado', { codigo: pedido.codigo, estado: pedido.estado });

// Solicitudes por revisar, las de recojo más cercano primero
async function pendientes() {
  const lista = await prisma.pedido.findMany({
    where: { estado: 'SOLICITADO' },
    include: {
      cliente: { select: { nombres: true, celular: true } },
      items: { include: { producto: { select: { nombre: true } } }, orderBy: { id: 'asc' } },
    },
    orderBy: { fechaRecojo: 'asc' },
  });
  return lista.map((p) => ({
    codigo: p.codigo,
    total: Number(p.total),
    fechaRecojo: p.fechaRecojo,
    solicitadoAt: p.createdAt,
    nota: p.nota,
    cliente: p.cliente,
    items: p.items.map((i) => ({ nombre: i.producto.nombre, cantidad: i.cantidad, corte: i.corte, nota: i.nota })),
  }));
}

async function buscarSolicitud(codigo) {
  const p = await prisma.pedido.findUnique({ where: { codigo } });
  if (!p || p.canal !== 'WEB') throw new ErrorHttp(404, 'Pedido no encontrado');
  if (p.estado !== 'SOLICITADO') throw new ErrorHttp(409, 'Esta solicitud ya fue revisada');
  return p;
}

// El negocio se compromete a producirlo: se separa el stock y el cliente tiene un plazo para pagar
async function aprobar(codigo, usuario) {
  const encontrado = await buscarSolicitud(codigo);
  const { reglas } = await pedidos.reglasNegocio();
  const metodo = pasarelaActiva().metodo ?? 'PASARELA';

  const pedido = await prisma.$transaction(async (tx) => {
    const p = await pedidos.bloquearPedido(tx, encontrado.id);
    if (p.estado !== 'SOLICITADO') throw new ErrorHttp(409, 'Esta solicitud ya fue revisada');
    const fecha = pedidos.fechaStock(p);
    for (const item of p.items) {
      const mov = { productoId: item.productoId, fecha, cantidad: item.cantidad };
      await ampliarCupo(tx, mov);
      await reservarStock(tx, mov); // si ya hay producción registrada y no alcanza, la aprobación falla con 409
    }
    // El plazo para pagar nunca pasa de la hora de recojo
    const plazo = new Date(Math.min(Date.now() + reglas.horasPagoAprobado * 3_600_000, p.fechaRecojo.getTime()));
    await tx.pago.create({ data: { pedidoId: p.id, metodo, estado: 'PENDIENTE', monto: p.total, usuarioId: p.clienteId } });
    return tx.pedido.update({
      where: { id: p.id },
      data: { estado: 'PENDIENTE_PAGO', aprobadoAt: new Date(), reservaExpiraAt: plazo },
      include: { ...pedidos.INCLUIR, cliente: true },
    });
  });

  await registrarAuditoria({ usuarioId: usuario.id, entidad: 'pedido', entidadId: pedido.id, accion: 'APROBAR_SOLICITUD' });
  avisarCliente(pedido);
  emitir('caja', 'solicitud:revisada', { pedido: codigo });
  emitir('publico', 'stock:actualizado', { fecha: pedidos.fechaStock(pedido) });
  correos.enviarAprobacion(pedido, pedido.cliente).catch((e) => console.error('Correo de aprobación no enviado', e.message));
  return { codigo, estado: pedido.estado, reservaExpiraAt: pedido.reservaExpiraAt };
}

async function rechazar(codigo, motivo, usuario) {
  const encontrado = await buscarSolicitud(codigo);
  const pedido = await prisma.$transaction(async (tx) => {
    const p = await pedidos.bloquearPedido(tx, encontrado.id);
    if (p.estado !== 'SOLICITADO') throw new ErrorHttp(409, 'Esta solicitud ya fue revisada');
    await pedidos.cancelarPendiente(tx, p, `No pudimos aceptar tu pedido: ${motivo}`);
    return tx.pedido.findUnique({ where: { id: p.id }, include: { ...pedidos.INCLUIR, cliente: true } });
  });

  await registrarAuditoria({ usuarioId: usuario.id, entidad: 'pedido', entidadId: pedido.id, accion: 'RECHAZAR_SOLICITUD', motivo });
  avisarCliente(pedido);
  emitir('caja', 'solicitud:revisada', { pedido: codigo });
  correos.enviarRechazo(pedido, pedido.cliente, motivo).catch(() => {});
  return { codigo, estado: pedido.estado };
}

module.exports = { pendientes, aprobar, rechazar };
