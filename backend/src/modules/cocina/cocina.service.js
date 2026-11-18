// Pantalla de cocina (CU11 Atender comandas, RF10): comandas de salón y de pedidos web del día, en tiempo real.
const prisma = require('../../lib/prisma');
const { ErrorHttp } = require('../../lib/errores');
const { hoyLima, sumarDias, instanteLima } = require('../../lib/fechas');
const { emitir } = require('../../sockets');

const MINUTOS_ANTES_DEL_RECOJO = 30; // los pedidos web se preparan para estar listos antes de la hora de recojo

// Transiciones permitidas (incluye volver un paso atrás por si se marcó por error)
const TRANSICIONES = {
  NUEVA: ['EN_PREPARACION', 'LISTA'],
  EN_PREPARACION: ['LISTA', 'NUEVA'],
  LISTA: ['EN_PREPARACION'],
};

const INCLUIR = {
  items: { include: { producto: { select: { nombre: true } } }, orderBy: { id: 'asc' } },
  pedido: {
    include: {
      mesas: { include: { mesa: { select: { numero: true } } } },
      mozo: { select: { id: true, nombres: true } },
      cliente: { select: { nombres: true } },
    },
  },
};

function aDto(c) {
  const web = c.pedido.canal === 'WEB';
  const objetivo = web ? new Date(c.pedido.fechaRecojo.getTime() - MINUTOS_ANTES_DEL_RECOJO * 60_000) : c.createdAt;
  return {
    id: c.id,
    numero: c.numero,
    estado: c.estado,
    canal: c.pedido.canal,
    pedido: c.pedido.codigo,
    mesas: c.pedido.mesas.map((m) => m.mesa.numero).sort((a, b) => a - b),
    mozo: c.pedido.mozo,
    cliente: web ? c.pedido.cliente?.nombres : null,
    fechaRecojo: web ? c.pedido.fechaRecojo : null,
    horaObjetivo: objetivo,
    createdAt: c.createdAt,
    iniciadaAt: c.iniciadaAt,
    listaAt: c.listaAt,
    impresaAt: c.impresaAt,
    nota: c.pedido.nota,
    items: c.items.map((i) => ({ id: i.id, nombre: i.producto.nombre, cantidad: i.cantidad, corte: i.corte, nota: i.nota, anulado: i.anulado })),
  };
}

async function tablero() {
  const hoy = hoyLima();
  const desde = instanteLima(hoy, '00:00');
  const hasta = instanteLima(sumarDias(hoy, 1), '00:00');

  const comandas = await prisma.comanda.findMany({
    where: {
      estado: { in: ['NUEVA', 'EN_PREPARACION', 'LISTA'] },
      pedido: {
        estado: { not: 'CANCELADO' },
        // Salón: las del día. Web: solo las que se recogen hoy (las de otros días aparecen ese día)
        OR: [
          { canal: 'SALON', createdAt: { gte: desde } },
          { canal: 'WEB', fechaRecojo: { gte: desde, lt: hasta } },
          { canal: 'MOSTRADOR', createdAt: { gte: desde } },
        ],
      },
    },
    include: INCLUIR,
  });

  return comandas.map(aDto).sort((a, b) => new Date(a.horaObjetivo) - new Date(b.horaObjetivo));
}

async function cambiarEstado(id, estado) {
  const resultado = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM comanda WHERE id = ${id} FOR UPDATE`;
    const c = await tx.comanda.findUnique({ where: { id }, include: INCLUIR });
    if (!c) throw new ErrorHttp(404, 'Comanda no encontrada');
    if (!TRANSICIONES[c.estado]?.includes(estado)) {
      throw new ErrorHttp(409, `La comanda #${c.numero} ya está ${c.estado.toLowerCase().replace('_', ' ')}`);
    }

    const datos = { estado };
    if (estado === 'EN_PREPARACION' && !c.iniciadaAt) datos.iniciadaAt = new Date();
    if (estado === 'LISTA') datos.listaAt = new Date();
    if (estado !== 'LISTA') datos.listaAt = null;
    const actualizada = await tx.comanda.update({ where: { id }, data: datos, include: INCLUIR });

    // Pedido web: queda "Listo para recoger" cuando todas sus comandas están listas
    let pedidoListo = null;
    if (c.pedido.canal === 'WEB') {
      const pendientes = await tx.comanda.count({ where: { pedidoId: c.pedidoId, estado: { in: ['NUEVA', 'EN_PREPARACION'] } } });
      const nuevoEstado = pendientes === 0 ? 'LISTO' : 'CONFIRMADO';
      if (['CONFIRMADO', 'LISTO'].includes(c.pedido.estado) && c.pedido.estado !== nuevoEstado) {
        await tx.pedido.update({ where: { id: c.pedidoId }, data: { estado: nuevoEstado } });
        pedidoListo = nuevoEstado === 'LISTO';
      }
    }
    return { comanda: aDto(actualizada), pedidoListo };
  });

  const { comanda } = resultado;
  emitir('cocina', 'comanda:actualizada', { pedido: comanda.pedido });
  if (comanda.canal === 'SALON') {
    emitir('salon', estado === 'LISTA' ? 'comanda:lista' : 'mesa:actualizada', {
      pedido: comanda.pedido,
      numero: comanda.numero,
      mesas: comanda.mesas,
      mozoId: comanda.mozo?.id,
    });
  }
  if (resultado.pedidoListo) emitir('caja', 'pedido:listo', { pedido: comanda.pedido, cliente: comanda.cliente });
  if (comanda.canal === 'MOSTRADOR') emitir('caja', estado === 'LISTA' ? 'mostrador:listo' : 'caja:actualizada', { pedido: comanda.pedido, numero: comanda.numero });
  return comanda;
}

async function marcarImpresa(id) {
  const c = await prisma.comanda.findUnique({ where: { id } });
  if (!c) throw new ErrorHttp(404, 'Comanda no encontrada');
  await prisma.comanda.update({ where: { id }, data: { impresaAt: new Date() } });
}

module.exports = { TRANSICIONES, tablero, cambiarEstado, marcarImpresa };
