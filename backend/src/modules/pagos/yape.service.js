// Pago con Yape verificado por una persona: el cliente reporta su n.° de operación, la caja lo busca
// en la app de Yape del negocio y lo confirma o lo rechaza. No se confía en capturas de pantalla.
const prisma = require('../../lib/prisma');
const { ErrorHttp } = require('../../lib/errores');
const { registrarAuditoria } = require('../../lib/auditoria');
const { emitir } = require('../../sockets');
const { reservarStock } = require('../stock/inventario');
const pedidos = require('../pedidos/pedidos.service');
const { confirmarPago } = require('./pagos.service');
const { sesionAbierta } = require('../caja/sesion.service');

const avisarCliente = (pedido) =>
  pedido.clienteId && emitir(`usuario:${pedido.clienteId}`, 'pedido:actualizado', { codigo: pedido.codigo, estado: pedido.estado });

// El cliente avisa que ya yapeó
async function reportar(usuario, codigo, { operacion, pagador }) {
  const encontrado = await pedidos.buscarDelCliente(usuario, codigo);

  const repetida = await prisma.pago.findFirst({
    where: { metodo: 'YAPE', referencia: operacion, estado: { in: ['PENDIENTE', 'APROBADO'] }, pedidoId: { not: encontrado.id } },
  });
  if (repetida) throw new ErrorHttp(409, 'Ese número de operación ya se usó en otro pedido. Revísalo en tu app de Yape');

  let vencido = false;
  try {
    await prisma.$transaction(async (tx) => {
      const p = await pedidos.bloquearPedido(tx, encontrado.id);
      if (p.estado === 'VERIFICANDO_PAGO') throw new ErrorHttp(409, 'Ya recibimos tu aviso de pago y lo estamos verificando');
      vencido = p.estado === 'CANCELADO' && Boolean(p.motivoCancelacion?.startsWith('Venció'));
      if (p.estado !== 'PENDIENTE_PAGO' && !vencido) throw new ErrorHttp(409, 'Este pedido ya no espera pago');

      // Yapeó justo cuando venció el tiempo: se vuelven a separar los productos si aún quedan
      if (vencido) {
        for (const item of p.items) {
          await reservarStock(tx, { productoId: item.productoId, fecha: pedidos.fechaStock(p), cantidad: item.cantidad });
        }
      }

      const datos = { metodo: 'YAPE', referencia: operacion, pagador, reportadoAt: new Date(), observacion: null, usuarioId: usuario.id };
      const pendiente = p.pagos.find((pg) => pg.estado === 'PENDIENTE');
      if (pendiente) await tx.pago.update({ where: { id: pendiente.id }, data: datos });
      else await tx.pago.create({ data: { ...datos, pedidoId: p.id, estado: 'PENDIENTE', monto: p.total } });

      await tx.pedido.update({
        where: { id: p.id },
        data: { estado: 'VERIFICANDO_PAGO', reservaExpiraAt: null, motivoCancelacion: null, cerradoAt: null },
      });
    });
  } catch (err) {
    if (vencido && err.status === 409) {
      await registrarAuditoria({
        usuarioId: usuario.id,
        entidad: 'pedido',
        entidadId: encontrado.id,
        accion: 'REEMBOLSO_PENDIENTE',
        motivo: `Yape reportado sin stock: ${err.message}`,
        datos: { operacion, pagador },
      });
      throw new ErrorHttp(
        409,
        `Se acabó el tiempo y esos productos ya no están disponibles. Escríbenos por WhatsApp con tu número de operación ${operacion} y te devolvemos el dinero`,
      );
    }
    throw err;
  }

  emitir('caja', 'yape:reportado', { pedido: codigo });
  if (vencido) emitir('publico', 'stock:actualizado', { fecha: pedidos.fechaStock(encontrado) });
  return pedidos.detalle(usuario, codigo);
}

// Pagos reportados que la caja aún no revisa (los más antiguos primero)
async function pendientes() {
  const lista = await prisma.pedido.findMany({
    where: { estado: 'VERIFICANDO_PAGO' },
    include: {
      cliente: { select: { nombres: true, celular: true } },
      items: { include: { producto: { select: { nombre: true } } }, orderBy: { id: 'asc' } },
      pagos: { where: { estado: 'PENDIENTE', metodo: 'YAPE' }, orderBy: { id: 'desc' }, take: 1 },
    },
    orderBy: { updatedAt: 'asc' },
  });
  return lista.map((p) => ({
    codigo: p.codigo,
    total: Number(p.total),
    fechaRecojo: p.fechaRecojo,
    cliente: p.cliente,
    items: p.items.map((i) => ({ nombre: i.producto.nombre, cantidad: i.cantidad })),
    operacion: p.pagos[0]?.referencia ?? null,
    pagador: p.pagos[0]?.pagador ?? null,
    reportadoAt: p.pagos[0]?.reportadoAt ?? p.updatedAt,
  }));
}

async function buscarPorVerificar(codigo) {
  const p = await prisma.pedido.findUnique({ where: { codigo }, include: { pagos: { where: { estado: 'PENDIENTE' }, orderBy: { id: 'desc' } } } });
  if (!p || p.canal !== 'WEB') throw new ErrorHttp(404, 'Pedido no encontrado');
  if (p.estado !== 'VERIFICANDO_PAGO') throw new ErrorHttp(409, 'Este pago ya fue revisado');
  return p;
}

// La caja vio el pago en la app: el pedido pasa a cocina y el cliente recibe su código de recojo
async function confirmar(codigo, usuario) {
  const p = await buscarPorVerificar(codigo);
  // El Yape confirmado entra al resumen de la caja abierta (no al efectivo del cajón)
  const sesion = await sesionAbierta();
  const confirmado = await confirmarPago(p.id, {
    montoCentimos: Math.round(Number(p.total) * 100),
    transaccionId: p.pagos[0]?.referencia ?? null,
    metodo: 'YAPE',
    usuarioId: usuario.id,
    sesionCajaId: sesion?.id ?? null,
    estadoEsperado: 'VERIFICANDO_PAGO',
  });
  if (!confirmado) throw new ErrorHttp(409, 'Este pago ya fue revisado');
  await registrarAuditoria({ usuarioId: usuario.id, entidad: 'pedido', entidadId: p.id, accion: 'CONFIRMAR_YAPE', datos: { operacion: p.pagos[0]?.referencia } });
  emitir('caja', 'yape:revisado', { pedido: codigo });
  return { codigo, estado: confirmado.estado, codigoRecojo: confirmado.codigoRecojo };
}

// El pago no aparece en la app: el cliente tiene otra ventana de reserva para corregir el número
async function rechazar(codigo, motivo, usuario) {
  const encontrado = await buscarPorVerificar(codigo);
  const { reglas } = await pedidos.reglasNegocio();

  const pedido = await prisma.$transaction(async (tx) => {
    const p = await pedidos.bloquearPedido(tx, encontrado.id);
    if (p.estado !== 'VERIFICANDO_PAGO') throw new ErrorHttp(409, 'Este pago ya fue revisado');
    await tx.pago.updateMany({
      where: { pedidoId: p.id, estado: 'PENDIENTE' },
      data: { estado: 'RECHAZADO', observacion: motivo, usuarioId: usuario.id },
    });
    return tx.pedido.update({
      where: { id: p.id },
      data: { estado: 'PENDIENTE_PAGO', reservaExpiraAt: new Date(Date.now() + reglas.minutosReservaPago * 60_000) },
    });
  });

  await registrarAuditoria({ usuarioId: usuario.id, entidad: 'pedido', entidadId: pedido.id, accion: 'RECHAZAR_YAPE', motivo });
  avisarCliente(pedido);
  emitir('caja', 'yape:revisado', { pedido: codigo });
  return { codigo, estado: pedido.estado };
}

module.exports = { reportar, pendientes, confirmar, rechazar };
