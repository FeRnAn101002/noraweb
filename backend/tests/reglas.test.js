const { createHmac } = require('node:crypto');
const { horariosDisponibles, validarRecojo, puedeCancelarConDevolucion, REGLAS_POR_DEFECTO } = require('../src/modules/pedidos/reglas');
const { calcularDisponibilidad, ESTADO } = require('../src/modules/catalogo/disponibilidad');
const izipay = require('../src/modules/pagos/pasarelas/izipay');

const HOY = '2026-10-15';
const min = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));

describe('horarios de recojo (RN03, RN04)', () => {
  test('para hoy: desde 60 minutos después de la hora actual', () => {
    const { horarios } = horariosDisponibles({ fecha: HOY, hoy: HOY, minutosAhora: min('10:10') });
    expect(horarios[0]).toBe('11:30'); // 11:10 redondeado al siguiente intervalo de 30 min
    expect(horarios.at(-1)).toBe('17:30');
  });

  test('para hoy después de las 4 p. m. no hay horarios', () => {
    const r = horariosDisponibles({ fecha: HOY, hoy: HOY, minutosAhora: min('16:05') });
    expect(r.horarios).toEqual([]);
    expect(r.motivo).toMatch(/16:00/);
  });

  test('otro día: todo el horario de atención', () => {
    const { horarios } = horariosDisponibles({ fecha: '2026-10-17', hoy: HOY, minutosAhora: min('20:00') });
    expect(horarios).toHaveLength(16); // 10:00 … 17:30
  });

  test('no más de 7 días de anticipación ni fechas pasadas', () => {
    expect(horariosDisponibles({ fecha: '2026-10-23', hoy: HOY, minutosAhora: 0 }).horarios).toEqual([]);
    expect(horariosDisponibles({ fecha: '2026-10-22', hoy: HOY, minutosAhora: 0 }).horarios.length).toBeGreaterThan(0);
    expect(horariosDisponibles({ fecha: '2026-10-14', hoy: HOY, minutosAhora: 0 }).motivo).toMatch(/pasó/);
  });

  test('las fuentes enteras requieren un día de anticipación', () => {
    const fuente = { nombre: 'Fuente entera', anticipacionDias: 1 };
    const base = { hora: '12:00', hoy: HOY, minutosAhora: min('09:00'), productos: [fuente] };
    expect(validarRecojo({ ...base, fecha: HOY })).toMatch(/anticipación/);
    expect(validarRecojo({ ...base, fecha: '2026-10-16' })).toBeNull();
  });

  test('rechaza una hora fuera de los intervalos', () => {
    expect(validarRecojo({ fecha: '2026-10-16', hora: '12:10', hoy: HOY, minutosAhora: 0, productos: [] })).toMatch(/horario/);
  });
});

describe('cancelación con devolución (RN07)', () => {
  const recojo = new Date('2026-10-16T12:00:00-05:00');
  test('hasta 2 horas antes', () => {
    expect(puedeCancelarConDevolucion({ fechaRecojo: recojo, ahora: new Date('2026-10-16T10:00:00-05:00') })).toBe(true);
    expect(puedeCancelarConDevolucion({ fechaRecojo: recojo, ahora: new Date('2026-10-16T10:01:00-05:00') })).toBe(false);
  });
  test('usa la regla configurada', () => {
    const reglas = { ...REGLAS_POR_DEFECTO, horasCancelacionConDevolucion: 24 };
    expect(puedeCancelarConDevolucion({ fechaRecojo: recojo, ahora: new Date('2026-10-15T13:00:00-05:00'), reglas })).toBe(false);
  });
});

describe('disponibilidad con preventa', () => {
  const diario = { tipoStock: 'DIARIO', anticipacionDias: 0, porcionesPorUnidad: 1 };
  test('sin producción registrada usa el cupo de preventa', () => {
    const r = calcularDisponibilidad(diario, { produccion: null, cupoPreventa: 60, vendido: 10, reservado: 5 });
    expect(r).toEqual({ estado: ESTADO.DISPONIBLE, disponible: 45 });
  });
  test('una fuente entera se puede encargar para mañana con el cupo del producto base', () => {
    const fuente = { ...diario, anticipacionDias: 1, porcionesPorUnidad: 12 };
    const stock = { produccion: null, cupoPreventa: 60, vendido: 0, reservado: 0 };
    expect(calcularDisponibilidad(fuente, stock, { diasHasta: 0 }).estado).toBe(ESTADO.ENCARGO);
    expect(calcularDisponibilidad(fuente, stock, { diasHasta: 1 })).toEqual({ estado: ESTADO.DISPONIBLE, disponible: 5 });
  });
});

describe('firma de Izipay (kr-hash)', () => {
  test('acepta un HMAC-SHA256 correcto y rechaza uno alterado', () => {
    const answer = JSON.stringify({ orderStatus: 'PAID', orderDetails: { orderId: 'NW-ABC234' } });
    const clave = 'clave-de-prueba';
    const hash = createHmac('sha256', clave).update(answer).digest('hex');
    expect(izipay._firmaValida(answer, hash, clave)).toBe(true);
    expect(izipay._firmaValida(answer.replace('PAID', 'UNPAID'), hash, clave)).toBe(false);
    expect(izipay._firmaValida(answer, 'abc', clave)).toBe(false);
    expect(izipay._firmaValida(answer, hash, '')).toBe(false);
  });
});
