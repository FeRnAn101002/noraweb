const { calcularDisponibilidad, cupoPreventaRestante, ESTADO } = require('../src/modules/catalogo/disponibilidad');

const diario = { tipoStock: 'DIARIO', anticipacionDias: 0, porcionesPorUnidad: 1 };

describe('calcularDisponibilidad', () => {
  test('descuenta lo vendido y lo reservado de la producción', () => {
    const r = calcularDisponibilidad(diario, { produccion: 48, vendido: 10, reservado: 3 });
    expect(r).toEqual({ estado: ESTADO.DISPONIBLE, disponible: 35 });
  });

  test('marca AGOTADO cuando no queda nada (RN02)', () => {
    const r = calcularDisponibilidad(diario, { produccion: 30, vendido: 30, reservado: 0 });
    expect(r).toEqual({ estado: ESTADO.AGOTADO, disponible: 0 });
  });

  test('nunca devuelve negativos aunque haya sobreventa registrada', () => {
    const r = calcularDisponibilidad(diario, { produccion: 5, vendido: 7, reservado: 0 });
    expect(r.disponible).toBe(0);
  });

  test('SIN_REGISTRO si cocina aún no registró la producción', () => {
    expect(calcularDisponibilidad(diario, null).estado).toBe(ESTADO.SIN_REGISTRO);
    expect(calcularDisponibilidad(diario, { produccion: null, vendido: 0, reservado: 0 }).estado).toBe(ESTADO.SIN_REGISTRO);
  });

  test('productos con anticipación (fuentes enteras) se muestran como ENCARGO', () => {
    const fuente = { ...diario, anticipacionDias: 1, porcionesPorUnidad: 12 };
    expect(calcularDisponibilidad(fuente, { produccion: 48, vendido: 0, reservado: 0 }).estado).toBe(ESTADO.ENCARGO);
  });

  test('un derivado de 12 porciones convierte el stock base en unidades enteras', () => {
    const derivado = { ...diario, porcionesPorUnidad: 12 };
    expect(calcularDisponibilidad(derivado, { produccion: 30, vendido: 0, reservado: 0 }).disponible).toBe(2);
  });

  test('stock continuo (bebidas) usa stockActual', () => {
    const bebida = { tipoStock: 'CONTINUO', anticipacionDias: 0, stockActual: 0 };
    expect(calcularDisponibilidad(bebida, null)).toEqual({ estado: ESTADO.AGOTADO, disponible: 0 });
  });
});

describe('cupoPreventaRestante', () => {
  test('resta lo vendido y reservado del cupo web', () => {
    expect(cupoPreventaRestante({ cupoPreventa: 60, vendido: 20, reservado: 5 })).toBe(35);
    expect(cupoPreventaRestante(null)).toBe(0);
  });
});
