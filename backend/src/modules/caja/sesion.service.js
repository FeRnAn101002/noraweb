// Sesión de caja: apertura con fondo inicial, ingresos/egresos con motivo y cierre con arqueo.
// El local tiene una sola caja: solo puede haber una sesión abierta a la vez.
const prisma = require('../../lib/prisma');
const { ErrorHttp } = require('../../lib/errores');
const { registrarAuditoria } = require('../../lib/auditoria');
const { hoyLima, instanteLima, sumarDias } = require('../../lib/fechas');
const { emitir } = require('../../sockets');

const c = (n) => Math.round(Number(n ?? 0) * 100);
const s = (centimos) => centimos / 100;

async function sesionAbierta(cliente = prisma) {
  return cliente.sesionCaja.findFirst({ where: { cerradaAt: null }, include: { cajero: { select: { id: true, nombres: true } } } });
}

async function exigirSesionAbierta(cliente = prisma) {
  const sesion = await sesionAbierta(cliente);
  if (!sesion) throw new ErrorHttp(409, 'La caja está cerrada. Ábrela para cobrar');
  return sesion;
}

// Totales de la sesión: lo cobrado por método, ingresos/egresos y el efectivo que debería haber
async function resumen(sesion) {
  const [pagos, movimientos, web, yapeWeb] = await Promise.all([
    prisma.pago.groupBy({ by: ['metodo'], where: { sesionCajaId: sesion.id, estado: 'APROBADO' }, _sum: { monto: true }, _count: true }),
    prisma.movimientoCaja.findMany({ where: { sesionCajaId: sesion.id }, orderBy: { id: 'asc' } }),
    // Informativo: ventas web pagadas en línea durante la sesión (no pasan por el cajón)
    prisma.pago.aggregate({
      where: { metodo: 'PASARELA', estado: 'APROBADO', createdAt: { gte: sesion.abiertaAt, ...(sesion.cerradaAt ? { lte: sesion.cerradaAt } : {}) } },
      _sum: { monto: true },
      _count: true,
    }),
    // De lo cobrado por Yape, cuánto vino de pedidos web verificados en esta caja
    prisma.pago.aggregate({
      where: { sesionCajaId: sesion.id, metodo: 'YAPE', estado: 'APROBADO', pedido: { canal: 'WEB' } },
      _sum: { monto: true },
      _count: true,
    }),
  ]);

  const porMetodo = Object.fromEntries(['EFECTIVO', 'YAPE', 'TARJETA'].map((m) => [m, { total: 0, cantidad: 0 }]));
  for (const p of pagos) porMetodo[p.metodo] = { total: s(c(p._sum.monto)), cantidad: p._count };

  const ingresos = movimientos.filter((m) => m.tipo === 'INGRESO').reduce((t, m) => t + c(m.monto), 0);
  const egresos = movimientos.filter((m) => m.tipo === 'EGRESO').reduce((t, m) => t + c(m.monto), 0);
  const efectivoEsperado = c(sesion.montoInicial) + c(porMetodo.EFECTIVO.total) + ingresos - egresos;

  return {
    porMetodo,
    totalCobrado: s(c(porMetodo.EFECTIVO.total) + c(porMetodo.YAPE.total) + c(porMetodo.TARJETA.total)),
    web: { total: s(c(web._sum.monto)), cantidad: web._count },
    yapeWeb: { total: s(c(yapeWeb._sum.monto)), cantidad: yapeWeb._count },
    ingresos: s(ingresos),
    egresos: s(egresos),
    movimientos: movimientos.map((m) => ({ id: m.id, tipo: m.tipo, monto: Number(m.monto), motivo: m.motivo, createdAt: m.createdAt })),
    efectivoEsperado: s(efectivoEsperado),
  };
}

function aDto(sesion, res) {
  return {
    id: sesion.id,
    cajero: sesion.cajero,
    montoInicial: Number(sesion.montoInicial),
    abiertaAt: sesion.abiertaAt,
    cerradaAt: sesion.cerradaAt,
    efectivoContado: sesion.efectivoContado == null ? null : Number(sesion.efectivoContado),
    diferencia: sesion.diferencia == null ? null : Number(sesion.diferencia),
    observacion: sesion.observacion,
    resumen: res,
  };
}

async function estado() {
  const sesion = await sesionAbierta();
  if (!sesion) {
    const ultima = await prisma.sesionCaja.findFirst({ where: { cerradaAt: { not: null } }, orderBy: { cerradaAt: 'desc' }, include: { cajero: { select: { id: true, nombres: true } } } });
    return { abierta: null, ultimaCerrada: ultima ? aDto(ultima, null) : null };
  }
  return { abierta: aDto(sesion, await resumen(sesion)), ultimaCerrada: null };
}

async function abrir({ montoInicial }, usuario) {
  const sesion = await prisma.$transaction(async (tx) => {
    // Bloqueo de tabla simple: evita dos aperturas simultáneas
    await tx.$queryRaw`SELECT id FROM sesion_caja WHERE cerrada_at IS NULL FOR UPDATE`;
    if (await sesionAbierta(tx)) throw new ErrorHttp(409, 'La caja ya está abierta');
    const nueva = await tx.sesionCaja.create({ data: { cajeroId: usuario.id, montoInicial }, include: { cajero: { select: { id: true, nombres: true } } } });
    await registrarAuditoria({ usuarioId: usuario.id, entidad: 'sesion_caja', entidadId: nueva.id, accion: 'ABRIR_CAJA', datos: { montoInicial } }, tx);
    return nueva;
  });
  emitir('caja', 'caja:actualizada', {});
  return aDto(sesion, await resumen(sesion));
}

async function registrarMovimiento({ tipo, monto, motivo }, usuario) {
  const sesion = await exigirSesionAbierta();
  if (tipo === 'EGRESO') {
    const { efectivoEsperado } = await resumen(sesion);
    if (c(monto) > c(efectivoEsperado)) throw new ErrorHttp(400, `No hay suficiente efectivo en caja (S/ ${efectivoEsperado.toFixed(2)})`);
  }
  await prisma.$transaction(async (tx) => {
    const mov = await tx.movimientoCaja.create({ data: { sesionCajaId: sesion.id, tipo, monto, motivo } });
    await registrarAuditoria({ usuarioId: usuario.id, entidad: 'sesion_caja', entidadId: sesion.id, accion: tipo, motivo, datos: { movimiento: mov.id, monto } }, tx);
  });
  emitir('caja', 'caja:actualizada', {});
  return aDto(sesion, await resumen(sesion));
}

// Cierre con arqueo: efectivo contado contra el esperado
async function cerrar({ efectivoContado, observacion }, usuario) {
  const sesion = await exigirSesionAbierta();
  const res = await resumen(sesion);
  const diferencia = s(c(efectivoContado) - c(res.efectivoEsperado));
  if (diferencia !== 0 && !observacion) {
    throw new ErrorHttp(400, `Hay una diferencia de S/ ${diferencia.toFixed(2)}: explica el motivo en la observación`);
  }

  const cerrada = await prisma.$transaction(async (tx) => {
    const actual = await tx.sesionCaja.findUnique({ where: { id: sesion.id } });
    if (actual.cerradaAt) throw new ErrorHttp(409, 'La caja ya fue cerrada');
    const s2 = await tx.sesionCaja.update({
      where: { id: sesion.id },
      data: { cerradaAt: new Date(), efectivoSistema: res.efectivoEsperado, efectivoContado, diferencia, observacion: observacion || null },
      include: { cajero: { select: { id: true, nombres: true } } },
    });
    await registrarAuditoria(
      { usuarioId: usuario.id, entidad: 'sesion_caja', entidadId: sesion.id, accion: 'CERRAR_CAJA', motivo: observacion || null, datos: { esperado: res.efectivoEsperado, efectivoContado, diferencia } },
      tx,
    );
    return s2;
  });
  emitir('caja', 'caja:actualizada', {});
  return { ...aDto(cerrada, await resumen(cerrada)), cerradaPor: usuario.nombres };
}

// Rango del día en Lima (para listados de caja)
function rangoHoy() {
  const hoy = hoyLima();
  return { desde: instanteLima(hoy, '00:00'), hasta: instanteLima(sumarDias(hoy, 1), '00:00') };
}

module.exports = { sesionAbierta, exigirSesionAbierta, estado, abrir, registrarMovimiento, cerrar, resumen, rangoHoy };
