// Reglas puras de disponibilidad (sin base de datos) para poder probarlas de forma aislada.

const ESTADO = {
  DISPONIBLE: 'DISPONIBLE',
  AGOTADO: 'AGOTADO', // RN02
  SIN_REGISTRO: 'SIN_REGISTRO', // cocina aún no registra la producción del día
  ENCARGO: 'ENCARGO', // requiere días de anticipación (fuentes enteras, RN03)
};

// Unidades disponibles de un producto de stock diario para el día consultado
function disponibleDiario(stock) {
  if (!stock || stock.produccion == null) return null;
  return Math.max(stock.produccion - stock.vendido - stock.reservado, 0);
}

// Cupo de preventa que aún puede venderse por web para un día sin producción registrada
function cupoPreventaRestante(stock) {
  if (!stock) return 0;
  return Math.max(stock.cupoPreventa - stock.vendido - stock.reservado, 0);
}

/**
 * Calcula cantidad y estado de un producto para el catálogo del día.
 * @param {object} producto  producto con tipoStock, stockActual, anticipacionDias, porcionesPorUnidad
 * @param {object|null} stockDia  fila de stock_diario del producto (o de su producto base)
 */
function calcularDisponibilidad(producto, stockDia) {
  if (producto.anticipacionDias > 0) {
    return { estado: ESTADO.ENCARGO, disponible: null };
  }

  if (producto.tipoStock === 'CONTINUO') {
    const disponible = Math.max(producto.stockActual ?? 0, 0);
    return { estado: disponible > 0 ? ESTADO.DISPONIBLE : ESTADO.AGOTADO, disponible };
  }

  const porciones = disponibleDiario(stockDia);
  if (porciones == null) return { estado: ESTADO.SIN_REGISTRO, disponible: null };

  const disponible = Math.floor(porciones / (producto.porcionesPorUnidad || 1));
  return { estado: disponible > 0 ? ESTADO.DISPONIBLE : ESTADO.AGOTADO, disponible };
}

module.exports = { ESTADO, disponibleDiario, cupoPreventaRestante, calcularDisponibilidad };
