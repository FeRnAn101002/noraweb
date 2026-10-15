// Movimientos atómicos de stock (RF17). Se usan dentro de transacciones de venta:
// el UPDATE condicional evita la sobreventa aunque dos ventas lleguen al mismo tiempo.
const { ErrorHttp } = require('../../lib/errores');
const { aFechaDb } = require('../../lib/fechas');

/**
 * Descuenta `cantidad` unidades de un producto para el día indicado.
 * - Fuentes enteras: descuentan porcionesPorUnidad × cantidad del producto base.
 * - Stock continuo (bebidas): descuenta de producto.stock_actual.
 * Lanza 409 si no hay suficiente disponibilidad.
 * @param {import('@prisma/client').Prisma.TransactionClient} tx
 */
async function descontarStock(tx, { productoId, fecha, cantidad }) {
  if (!Number.isInteger(cantidad) || cantidad <= 0) throw new ErrorHttp(400, 'Cantidad no válida');

  const producto = await tx.producto.findUnique({ where: { id: productoId } });
  if (!producto || !producto.activo) throw new ErrorHttp(404, 'Producto no encontrado');

  if (producto.tipoStock === 'CONTINUO') {
    const filas = await tx.$executeRaw`
      UPDATE producto SET stock_actual = stock_actual - ${cantidad}
      WHERE id = ${producto.id} AND stock_actual >= ${cantidad}`;
    if (filas === 0) throw new ErrorHttp(409, `No hay stock suficiente de ${producto.nombre}`);
    return;
  }

  const baseId = producto.productoBaseId ?? producto.id;
  const unidades = cantidad * (producto.porcionesPorUnidad || 1);
  const filas = await tx.$executeRaw`
    UPDATE stock_diario SET vendido = vendido + ${unidades}
    WHERE producto_id = ${baseId} AND fecha = ${aFechaDb(fecha)}
      AND produccion IS NOT NULL
      AND produccion - vendido - reservado >= ${unidades}`;
  if (filas === 0) throw new ErrorHttp(409, `No hay stock suficiente de ${producto.nombre}`);
}

// Devuelve unidades al stock (anulación de un ítem o pedido cancelado)
async function devolverStock(tx, { productoId, fecha, cantidad }) {
  const producto = await tx.producto.findUnique({ where: { id: productoId } });
  if (!producto) throw new ErrorHttp(404, 'Producto no encontrado');

  if (producto.tipoStock === 'CONTINUO') {
    await tx.$executeRaw`UPDATE producto SET stock_actual = stock_actual + ${cantidad} WHERE id = ${producto.id}`;
    return;
  }
  const baseId = producto.productoBaseId ?? producto.id;
  const unidades = cantidad * (producto.porcionesPorUnidad || 1);
  await tx.$executeRaw`
    UPDATE stock_diario SET vendido = GREATEST(vendido - ${unidades}, 0)
    WHERE producto_id = ${baseId} AND fecha = ${aFechaDb(fecha)}`;
}

// ───── Reservas durante el pago en línea (RF07, RN06) ─────
// Para días sin producción registrada se usa el cupo de preventa; con producción, lo producido.

async function datosMovimiento(tx, productoId, cantidad) {
  const producto = await tx.producto.findUnique({ where: { id: productoId } });
  if (!producto || !producto.activo) throw new ErrorHttp(404, 'Producto no encontrado');
  return { producto, baseId: producto.productoBaseId ?? producto.id, unidades: cantidad * (producto.porcionesPorUnidad || 1) };
}

async function reservarStock(tx, { productoId, fecha, cantidad }) {
  const { producto, baseId, unidades } = await datosMovimiento(tx, productoId, cantidad);

  if (producto.tipoStock === 'CONTINUO') {
    // Las bebidas no tienen reserva por día: se separan del inventario y se devuelven si no se paga
    const filas = await tx.$executeRaw`
      UPDATE producto SET stock_actual = stock_actual - ${cantidad}
      WHERE id = ${producto.id} AND stock_actual >= ${cantidad}`;
    if (filas === 0) throw new ErrorHttp(409, `No hay stock suficiente de ${producto.nombre}`);
    return;
  }

  const filas = await tx.$executeRaw`
    UPDATE stock_diario SET reservado = reservado + ${unidades}
    WHERE producto_id = ${baseId} AND fecha = ${aFechaDb(fecha)}
      AND COALESCE(produccion, cupo_preventa) - vendido - reservado >= ${unidades}`;
  if (filas === 0) throw new ErrorHttp(409, `No hay suficiente "${producto.nombre}" para esa fecha`);
}

// Pago aprobado: lo reservado pasa a vendido
async function confirmarReserva(tx, { productoId, fecha, cantidad }) {
  const { producto, baseId, unidades } = await datosMovimiento(tx, productoId, cantidad);
  if (producto.tipoStock === 'CONTINUO') return;

  const filas = await tx.$executeRaw`
    UPDATE stock_diario SET reservado = reservado - ${unidades}, vendido = vendido + ${unidades}
    WHERE producto_id = ${baseId} AND fecha = ${aFechaDb(fecha)} AND reservado >= ${unidades}`;
  if (filas === 0) throw new ErrorHttp(409, `La reserva de "${producto.nombre}" ya no existe`);
}

// Pago no realizado o pedido cancelado antes de pagar: se libera lo reservado
async function liberarReserva(tx, { productoId, fecha, cantidad }) {
  const { producto, baseId, unidades } = await datosMovimiento(tx, productoId, cantidad);
  if (producto.tipoStock === 'CONTINUO') {
    await tx.$executeRaw`UPDATE producto SET stock_actual = stock_actual + ${cantidad} WHERE id = ${producto.id}`;
    return;
  }
  await tx.$executeRaw`
    UPDATE stock_diario SET reservado = GREATEST(reservado - ${unidades}, 0)
    WHERE producto_id = ${baseId} AND fecha = ${aFechaDb(fecha)}`;
}

module.exports = { descontarStock, devolverStock, reservarStock, confirmarReserva, liberarReserva };
