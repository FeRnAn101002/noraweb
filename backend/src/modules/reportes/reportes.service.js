// Reportes (CU15, RF17): ventas por canal, productos más vendidos, demanda por día y métodos de pago.
// "Fecha de venta": día de recojo para pedidos web y día de consumo para salón/mostrador, en hora de Lima.
const { Prisma } = require('@prisma/client');
const prisma = require('../../lib/prisma');
const { ErrorHttp } = require('../../lib/errores');
const { diasEntre, sumarDias } = require('../../lib/fechas');

const MAX_DIAS = 366;

// Fragmentos SQL reutilizados (sin datos del usuario: las fechas van como parámetros)
const FECHA_VENTA = Prisma.sql`DATE(CONVERT_TZ(CASE WHEN p.canal = 'WEB' THEN p.fecha_recojo ELSE p.created_at END, '+00:00', '-05:00'))`;
const VENTA_VALIDA = Prisma.sql`((p.canal IN ('SALON', 'MOSTRADOR') AND p.estado = 'PAGADO') OR (p.canal = 'WEB' AND p.estado IN ('CONFIRMADO', 'LISTO', 'ENTREGADO')))`;

const num = (v) => (v == null ? 0 : Number(v));
const dia = (d) => (d instanceof Date ? d.toISOString().slice(0, 10) : String(d).slice(0, 10));
const DIAS_SEMANA = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

function validarRango(desde, hasta) {
  const dias = diasEntre(desde, hasta);
  if (Number.isNaN(dias) || dias < 0) throw new ErrorHttp(400, 'El rango de fechas no es válido');
  if (dias >= MAX_DIAS) throw new ErrorHttp(400, 'El rango máximo es de un año');
  return dias + 1;
}

async function resumen({ desde, hasta }) {
  const totalDias = validarRango(desde, hasta);
  const rango = Prisma.sql`${FECHA_VENTA} BETWEEN ${desde} AND ${hasta}`;

  const [porCanal, porDia, productos, demanda, metodos, cancelados] = await Promise.all([
    prisma.$queryRaw`
      SELECT p.canal, COUNT(*) AS pedidos, SUM(p.total) AS total
      FROM pedido p WHERE ${VENTA_VALIDA} AND ${rango} GROUP BY p.canal`,
    prisma.$queryRaw`
      SELECT ${FECHA_VENTA} AS fecha, p.canal, COUNT(*) AS pedidos, SUM(p.total) AS total
      FROM pedido p WHERE ${VENTA_VALIDA} AND ${rango} GROUP BY fecha, p.canal ORDER BY fecha`,
    prisma.$queryRaw`
      SELECT pr.id, pr.nombre, SUM(i.cantidad) AS unidades, SUM(i.cantidad * i.precio_unitario) AS monto
      FROM pedido_item i JOIN pedido p ON p.id = i.pedido_id JOIN producto pr ON pr.id = i.producto_id
      WHERE i.anulado = 0 AND ${VENTA_VALIDA} AND ${rango}
      GROUP BY pr.id, pr.nombre ORDER BY unidades DESC, monto DESC`,
    prisma.$queryRaw`
      SELECT ${FECHA_VENTA} AS fecha, pr.id, pr.nombre, SUM(i.cantidad) AS unidades
      FROM pedido_item i JOIN pedido p ON p.id = i.pedido_id JOIN producto pr ON pr.id = i.producto_id
      WHERE i.anulado = 0 AND ${VENTA_VALIDA} AND ${rango}
      GROUP BY fecha, pr.id, pr.nombre ORDER BY fecha`,
    prisma.$queryRaw`
      SELECT pg.metodo, COUNT(*) AS pagos, SUM(pg.monto) AS total
      FROM pago pg JOIN pedido p ON p.id = pg.pedido_id
      WHERE pg.estado = 'APROBADO' AND ${VENTA_VALIDA} AND ${rango} GROUP BY pg.metodo`,
    prisma.$queryRaw`
      SELECT COUNT(*) AS cantidad FROM pedido p
      WHERE p.canal = 'WEB' AND p.estado = 'CANCELADO' AND p.motivo_cancelacion = 'Cancelado por el cliente' AND ${rango}`,
  ]);

  const canales = ['SALON', 'WEB', 'MOSTRADOR'].map((canal) => {
    const fila = porCanal.find((f) => f.canal === canal);
    return { canal, pedidos: num(fila?.pedidos), total: num(fila?.total) };
  });
  const totalVentas = canales.reduce((t, x) => t + x.total, 0);
  const totalPedidos = canales.reduce((t, x) => t + x.pedidos, 0);

  // Serie diaria completa (los días sin ventas también aparecen, con cero)
  const dias = Array.from({ length: totalDias }, (_, i) => sumarDias(desde, i));
  const ventasPorDia = dias.map((fecha) => {
    const filas = porDia.filter((f) => dia(f.fecha) === fecha);
    const porCanalDia = Object.fromEntries(['SALON', 'WEB', 'MOSTRADOR'].map((cn) => [cn, num(filas.find((f) => f.canal === cn)?.total)]));
    return { fecha, ...porCanalDia, total: Object.values(porCanalDia).reduce((t, v) => t + v, 0), pedidos: filas.reduce((t, f) => t + num(f.pedidos), 0) };
  });

  // Demanda por producto y día, y promedio por día de la semana (para planificar la producción)
  const listaProductos = productos.map((p) => ({ id: p.id, nombre: p.nombre, unidades: num(p.unidades), monto: num(p.monto) }));
  const demandaPorDia = dias.map((fecha) => ({
    fecha,
    productos: Object.fromEntries(listaProductos.map((p) => [p.id, num(demanda.find((d) => dia(d.fecha) === fecha && d.id === p.id)?.unidades)])),
  }));
  const promedioSemana = DIAS_SEMANA.map((nombre, diaSemana) => {
    const delDia = demandaPorDia.filter((d) => new Date(`${d.fecha}T00:00:00Z`).getUTCDay() === diaSemana);
    return {
      dia: nombre,
      cantidadDias: delDia.length,
      productos: Object.fromEntries(
        listaProductos.map((p) => [p.id, delDia.length ? Math.round((delDia.reduce((t, d) => t + d.productos[p.id], 0) / delDia.length) * 10) / 10 : 0]),
      ),
    };
  });

  return {
    desde,
    hasta,
    kpis: {
      totalVentas: Math.round(totalVentas * 100) / 100,
      totalPedidos,
      ticketPromedio: totalPedidos ? Math.round((totalVentas / totalPedidos) * 100) / 100 : 0,
      unidades: listaProductos.reduce((t, p) => t + p.unidades, 0),
      cancelacionesWeb: num(cancelados[0]?.cantidad),
    },
    canales,
    metodos: ['EFECTIVO', 'YAPE', 'TARJETA', 'PASARELA'].map((m) => {
      const fila = metodos.find((f) => f.metodo === m);
      return { metodo: m, pagos: num(fila?.pagos), total: num(fila?.total) };
    }),
    ventasPorDia,
    productos: listaProductos,
    demandaPorDia,
    promedioSemana,
  };
}

// Detalle de ventas para Excel (CSV con BOM y separador ";" como espera Excel en español)
async function detalleCsv({ desde, hasta }) {
  validarRango(desde, hasta);
  const filas = await prisma.$queryRaw`
    SELECT ${FECHA_VENTA} AS fecha, p.codigo, p.canal, pr.nombre AS producto, i.cantidad, i.precio_unitario AS precio,
           i.cantidad * i.precio_unitario AS subtotal, i.corte
    FROM pedido_item i JOIN pedido p ON p.id = i.pedido_id JOIN producto pr ON pr.id = i.producto_id
    WHERE i.anulado = 0 AND ${VENTA_VALIDA} AND ${FECHA_VENTA} BETWEEN ${desde} AND ${hasta}
    ORDER BY fecha, p.codigo, i.id`;

  const celda = (v) => {
    const t = String(v ?? '');
    return /[";\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  const decimal = (v) => num(v).toFixed(2).replace('.', ',');
  const lineas = [
    ['Fecha', 'Pedido', 'Canal', 'Producto', 'Cantidad', 'Precio unitario', 'Subtotal', 'Corte'].join(';'),
    ...filas.map((f) => [dia(f.fecha), f.codigo, f.canal, f.producto, num(f.cantidad), decimal(f.precio), decimal(f.subtotal), f.corte ?? ''].map(celda).join(';')),
  ];
  return `﻿${lineas.join('\r\n')}\r\n`;
}

module.exports = { resumen, detalleCsv };
