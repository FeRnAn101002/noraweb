const prisma = require('../../lib/prisma');
const { ErrorHttp } = require('../../lib/errores');
const { hoyLima, aFechaDb, diasEntre } = require('../../lib/fechas');
const { calcularDisponibilidad } = require('./disponibilidad');

function productoPublico(p, stockPorProducto, diasHasta) {
  // Los derivados (fuente entera) usan el stock de su producto base
  const stock = stockPorProducto.get(p.productoBaseId ?? p.id) ?? null;
  const { estado, disponible } = calcularDisponibilidad(p, stock, { diasHasta });
  return {
    id: p.id,
    nombre: p.nombre,
    descripcion: p.descripcion,
    precio: Number(p.precio),
    imagenUrl: p.imagenUrl,
    admiteCorte: p.admiteCorte,
    anticipacionDias: p.anticipacionDias,
    estado,
    disponible,
  };
}

async function stockDelDia(fechaIso) {
  const filas = await prisma.stockDiario.findMany({ where: { fecha: aFechaDb(fechaIso) } });
  return new Map(filas.map((f) => [f.productoId, f]));
}

function validarFecha(fechaIso) {
  const dias = diasEntre(hoyLima(), fechaIso);
  if (Number.isNaN(dias) || dias < 0 || dias > 30) throw new ErrorHttp(400, 'Fecha no válida');
  return dias;
}

// CU02: catálogo por categorías con disponibilidad para el día elegido (hoy por defecto)
async function obtenerCatalogo(fechaIso = hoyLima()) {
  const diasHasta = validarFecha(fechaIso);
  const [categorias, stock] = await Promise.all([
    prisma.categoria.findMany({
      where: { activo: true },
      orderBy: { orden: 'asc' },
      include: { productos: { where: { activo: true }, orderBy: { orden: 'asc' } } },
    }),
    stockDelDia(fechaIso),
  ]);

  return {
    fecha: fechaIso,
    categorias: categorias
      .filter((c) => c.productos.length > 0)
      .map((c) => ({
        id: c.id,
        nombre: c.nombre,
        productos: c.productos.map((p) => productoPublico(p, stock, diasHasta)),
      })),
  };
}

async function obtenerProducto(id, fechaIso = hoyLima()) {
  const diasHasta = validarFecha(fechaIso);
  const producto = await prisma.producto.findFirst({ where: { id, activo: true } });
  if (!producto) throw new ErrorHttp(404, 'Producto no encontrado');
  return productoPublico(producto, await stockDelDia(fechaIso), diasHasta);
}

module.exports = { obtenerCatalogo, obtenerProducto };
