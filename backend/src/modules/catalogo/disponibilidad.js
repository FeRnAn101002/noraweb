// Reglas puras de disponibilidad (sin base de datos) para poder probarlas de forma aislada.

const ESTADO = {
  DISPONIBLE: 'DISPONIBLE',
  AGOTADO: 'AGOTADO', // RN02
  SIN_REGISTRO: 'SIN_REGISTRO', // sin producción registrada ni cupo de preventa para ese día
  ENCARGO: 'ENCARGO', // requiere más días de anticipación (fuentes enteras, RN03)
};

// Unidades disponibles de un producto de stock diario según la producción registrada
function disponibleDiario(stock) {
  if (!stock || stock.produccion == null) return null;
  return Math.max(stock.produccion - stock.vendido - stock.reservado, 0);
}

// Cupo de preventa que aún puede venderse por web para un día sin producción registrada
function cupoPreventaRestante(stock) {
  if (!stock) return 0;
  return Math.max((stock.cupoPreventa ?? 0) - stock.vendido - stock.reservado, 0);
}

/**
 * Calcula cantidad y estado de un producto para un día.
 * Con producción registrada manda lo producido; si no, el cupo de preventa web.
 * @param {object} producto  producto con tipoStock, stockActual, anticipacionDias, porcionesPorUnidad
 * @param {object|null} stockDia  fila de stock_diario del producto (o de su producto base)
 * @param {{diasHasta?: number}} contexto  días desde hoy hasta la fecha consultada
 */
function calcularDisponibilidad(producto, stockDia, { diasHasta = 0 } = {}) {
  if (producto.anticipacionDias > diasHasta) {
    return { estado: ESTADO.ENCARGO, disponible: null };
  }

  if (producto.tipoStock === 'CONTINUO') {
    const disponible = Math.max(producto.stockActual ?? 0, 0);
    return { estado: disponible > 0 ? ESTADO.DISPONIBLE : ESTADO.AGOTADO, disponible };
  }

  let porciones = disponibleDiario(stockDia);
  if (porciones == null) {
    if (!stockDia || !stockDia.cupoPreventa) return { estado: ESTADO.SIN_REGISTRO, disponible: null };
    porciones = cupoPreventaRestante(stockDia);
  }

  const disponible = Math.floor(porciones / (producto.porcionesPorUnidad || 1));
  return { estado: disponible > 0 ? ESTADO.DISPONIBLE : ESTADO.AGOTADO, disponible };
}

module.exports = { ESTADO, disponibleDiario, cupoPreventaRestante, calcularDisponibilidad };
