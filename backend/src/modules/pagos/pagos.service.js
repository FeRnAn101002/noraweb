// Resultado de los pagos en línea (CU05). Idempotente: el IPN y el retorno del navegador
// pueden llegar ambos, en cualquier orden y más de una vez.
const prisma = require('../../lib/prisma');
const { ErrorHttp } = require('../../lib/errores');
const { registrarAuditoria } = require('../../lib/auditoria');
const { codigoRecojo } = require('../../lib/codigos');
const { emitir } = require('../../sockets');
const { confirmarReserva, reservarStock } = require('../stock/inventario');
const pedidos = require('../pedidos/pedidos.service');
const correos = require('../pedidos/correos');
const { siguienteNumeroComanda } = require('../cocina/comandas');

const YA_PAGADO = ['CONFIRMADO', 'LISTO', 'ENTREGADO'];

// resultado: { montoCentimos, transaccionId, metodo?, usuarioId?, sesionCajaId?, estadoEsperado? }. Devuelve el pedido confirmado o null.
async function confirmarPago(pedidoId, resultado) {
  const metodo = resultado.metodo ?? 'PASARELA';
  let confirmado = null;
  try {
    confirmado = await prisma.$transaction(async (tx) => {
      const p = await pedidos.bloquearPedido(tx, pedidoId);
      if (YA_PAGADO.includes(p.estado)) return null; // ya procesado
      if (resultado.estadoEsperado && p.estado !== resultado.estadoEsperado) return null; // otra persona ya lo revisó

      const esperado = Math.round(Number(p.total) * 100);
      if (resultado.montoCentimos !== esperado) {
        throw new ErrorHttp(400, `Monto pagado (${resultado.montoCentimos}) distinto al del pedido (${esperado})`);
      }

      // Solo un pedido vencido por tiempo puede revivir; uno cancelado por el cliente se devuelve
      if (p.estado === 'CANCELADO' && !p.motivoCancelacion?.startsWith('Venció')) {
        throw new ErrorHttp(409, `El pedido ${p.codigo} fue cancelado antes de confirmarse el pago`);
      }

      const fecha = pedidos.fechaStock(p);
      for (const item of p.items) {
        const mov = { productoId: item.productoId, fecha, cantidad: item.cantidad };
        // Si la reserva venció antes de que llegara la confirmación, se intenta reservar de nuevo
        if (p.estado === 'CANCELADO') await reservarStock(tx, mov);
        await confirmarReserva(tx, mov);
      }

      const pendiente = p.pagos.find((pg) => pg.estado === 'PENDIENTE');
      if (pendiente) {
        await tx.pago.update({
          where: { id: pendiente.id },
          data: {
            estado: 'APROBADO',
            referencia: resultado.transaccionId,
            ...(resultado.usuarioId && { usuarioId: resultado.usuarioId }),
            ...(resultado.sesionCajaId && { sesionCajaId: resultado.sesionCajaId }),
          },
        });
      } else {
        await tx.pago.create({
          data: {
            pedidoId: p.id,
            metodo,
            estado: 'APROBADO',
            monto: p.total,
            referencia: resultado.transaccionId,
            usuarioId: resultado.usuarioId,
            sesionCajaId: resultado.sesionCajaId ?? null,
          },
        });
      }

      await tx.comanda.create({
        data: { pedidoId: p.id, numero: await siguienteNumeroComanda(tx), items: { connect: p.items.map((i) => ({ id: i.id })) } },
      });
      return tx.pedido.update({
        where: { id: p.id },
        data: { estado: 'CONFIRMADO', codigoRecojo: codigoRecojo(), reservaExpiraAt: null, motivoCancelacion: null, cerradoAt: null },
        include: { ...pedidos.INCLUIR, cliente: true },
      });
    });
  } catch (err) {
    // Se cobró pero ya no hay stock (o el monto no cuadra): queda registrado para devolver el dinero
    if (err.status === 409 || err.status === 400) {
      await prisma.pago.create({
        data: { pedidoId, metodo, estado: 'APROBADO', monto: resultado.montoCentimos / 100, referencia: resultado.transaccionId },
      });
      await registrarAuditoria({ entidad: 'pedido', entidadId: pedidoId, accion: 'REEMBOLSO_PENDIENTE', motivo: err.message, datos: resultado });
      console.error('Pago aprobado que no se pudo asignar al pedido', pedidoId, err.message);
      return null;
    }
    throw err;
  }

  if (!confirmado) return null;
  emitir(`usuario:${confirmado.clienteId}`, 'pedido:actualizado', { codigo: confirmado.codigo, estado: confirmado.estado });
  emitir('cocina', 'comanda:nueva', { pedido: confirmado.codigo, canal: 'WEB' });
  emitir('caja', 'pedido:web', { pedido: confirmado.codigo });
  emitir('publico', 'stock:actualizado', { fecha: pedidos.fechaStock(confirmado) });
  correos.enviarConfirmacion(confirmado, confirmado.cliente).catch((e) => console.error('Correo de confirmación no enviado', e.message));
  return confirmado;
}

async function registrarRechazo(pedidoId, resultado) {
  // CU05 4a: se marca el intento como rechazado; la reserva sigue hasta su vencimiento para poder reintentar
  await prisma.pago.updateMany({
    where: { pedidoId, estado: 'PENDIENTE' },
    data: { estado: 'RECHAZADO', referencia: resultado.transaccionId },
  });
}

/**
 * Procesa una respuesta ya verificada de la pasarela.
 * @param {{pasarela: object, answer: object, origen: 'IPN'|'RETORNO'|'SIMULADOR'}} p
 */
async function procesarResultado({ pasarela, answer, origen }) {
  const resultado = pasarela.interpretar(answer);
  if (!resultado.codigoPedido) throw new ErrorHttp(400, 'Respuesta de pago sin número de pedido');

  const pedido = await prisma.pedido.findUnique({ where: { codigo: resultado.codigoPedido } });
  if (!pedido) throw new ErrorHttp(404, 'Pedido no encontrado');

  // Trazabilidad e idempotencia por transacción
  const transaccionId = resultado.transaccionId ?? `${origen}-${pedido.codigo}-${Date.now()}`;
  const clave = { proveedor_transaccionId: { proveedor: pasarela.nombre, transaccionId } };
  const evento =
    (await prisma.eventoPasarela.findUnique({ where: clave })) ??
    (await prisma.eventoPasarela
      .create({ data: { proveedor: pasarela.nombre, transaccionId, firmaValida: true, payload: { origen, answer } } })
      .catch((e) => (e.code === 'P2002' ? prisma.eventoPasarela.findUnique({ where: clave }) : Promise.reject(e))));

  if (!evento.procesado) {
    if (resultado.aprobado) await confirmarPago(pedido.id, resultado);
    else await registrarRechazo(pedido.id, resultado);
    await prisma.eventoPasarela.update({ where: { id: evento.id }, data: { procesado: true } });
  }
  return { pedidoId: pedido.id, aprobado: resultado.aprobado };
}

module.exports = { procesarResultado, confirmarPago };
