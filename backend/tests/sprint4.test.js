// Integración del Sprint 4: caja (apertura, cobro dividido, mostrador, recojos, cierre) y reportes.
// Requiere MySQL levantado, la base sembrada y la caja CERRADA. Borra todo lo que crea al final.
const request = require('supertest');
const app = require('../src/app');
const prisma = require('../src/lib/prisma');
const { hoyLima, aFechaDb, instanteLima, sumarDias } = require('../src/lib/fechas');
const { desgloseIgv } = require('../src/modules/comprobantes/comprobantes.service');

const INICIO = new Date();
const HOY = hoyLima();
let caja;
let mozo;
let cocina;
let admin;
let producto;
let mesa;
let correlativoInicial;

const login = async (email) => (await request(app).post('/api/auth/login').send({ email, password: 'Nora2026!' })).body.token;
const como = (token) => ({
  get: (url) => request(app).get(url).set('Authorization', `Bearer ${token}`),
  post: (url, body) => request(app).post(url).set('Authorization', `Bearer ${token}`).send(body),
  patch: (url, body) => request(app).patch(url).set('Authorization', `Bearer ${token}`).send(body),
});
const vendidoHoy = async () => (await prisma.stockDiario.findUnique({ where: { productoId_fecha: { productoId: producto.id, fecha: aFechaDb(HOY) } } })).vendido;

beforeAll(async () => {
  if (await prisma.sesionCaja.findFirst({ where: { cerradaAt: null } })) {
    throw new Error('Hay una caja abierta en la base de desarrollo: ciérrala antes de correr estas pruebas');
  }
  [caja, mozo, cocina, admin] = (await Promise.all(['caja@noraweb.local', 'mozo1@noraweb.local', 'cocina@noraweb.local', 'admin@noraweb.local'].map(login))).map(como);
  const categoria = await prisma.categoria.findFirst({ where: { nombre: 'Humitas' } });
  producto = await prisma.producto.create({ data: { categoriaId: categoria.id, nombre: `Humita prueba S4 ${Date.now()}`, precio: 5 } });
  await prisma.stockDiario.create({ data: { productoId: producto.id, fecha: aFechaDb(HOY), produccion: 30 } });
  mesa = await prisma.mesa.create({ data: { numero: 800 + Math.floor(Math.random() * 99), zona: 'Prueba' } });
  correlativoInicial = (await prisma.serieComprobante.findUnique({ where: { serie: 'NV01' } })).correlativo;
});

afterAll(async () => {
  const pedidos = await prisma.pedido.findMany({
    where: { OR: [{ items: { some: { productoId: producto.id } } }, { mesas: { some: { mesaId: mesa.id } } }] },
    select: { id: true },
  });
  const ids = pedidos.map((p) => p.id);
  await prisma.comprobante.deleteMany({ where: { pedidoId: { in: ids } } });
  await prisma.pagoItem.deleteMany({ where: { pago: { pedidoId: { in: ids } } } });
  await prisma.pago.deleteMany({ where: { pedidoId: { in: ids } } });
  await prisma.pedidoItem.deleteMany({ where: { pedidoId: { in: ids } } });
  await prisma.comanda.deleteMany({ where: { pedidoId: { in: ids } } });
  await prisma.pedidoMesa.deleteMany({ where: { pedidoId: { in: ids } } });
  await prisma.pedido.deleteMany({ where: { id: { in: ids } } });
  const sesiones = await prisma.sesionCaja.findMany({ where: { abiertaAt: { gte: INICIO } }, select: { id: true } });
  await prisma.movimientoCaja.deleteMany({ where: { sesionCajaId: { in: sesiones.map((x) => x.id) } } });
  await prisma.sesionCaja.deleteMany({ where: { id: { in: sesiones.map((x) => x.id) } } });
  await prisma.auditoria.deleteMany({ where: { createdAt: { gte: INICIO }, entidad: { in: ['pedido', 'sesion_caja'] } } });
  await prisma.serieComprobante.update({ where: { serie: 'NV01' }, data: { correlativo: correlativoInicial } });
  await prisma.mesa.delete({ where: { id: mesa.id } });
  await prisma.stockDiario.deleteMany({ where: { productoId: producto.id } });
  await prisma.producto.delete({ where: { id: producto.id } });
  await prisma.$disconnect();
});

test('desglose del IGV incluido en el precio', () => {
  expect(desgloseIgv(10)).toEqual({ opGravada: 8.47, igv: 1.53, total: 10 });
  expect(desgloseIgv(41.5)).toEqual({ opGravada: 35.17, igv: 6.33, total: 41.5 });
});

describe('Caja', () => {
  let codigo;
  let items;

  test('no se cobra con la caja cerrada; se abre una sola vez', async () => {
    codigo = (await mozo.post('/api/salon/pedidos', { mesaIds: [mesa.id] })).body.codigo;
    const ronda = await mozo.post(`/api/salon/pedidos/${codigo}/comandas`, { items: [{ productoId: producto.id, cantidad: 4 }] });
    items = ronda.body.comandas[0].items;

    const cerrada = await caja.post(`/api/caja/cuentas/${codigo}/pagos`, { pagos: [{ metodo: 'EFECTIVO', monto: 20 }] });
    expect(cerrada.status).toBe(409);

    expect((await caja.post('/api/caja/sesion', { montoInicial: 100 })).status).toBe(201);
    expect((await caja.post('/api/caja/sesion', { montoInicial: 50 })).status).toBe(409);
  });

  test('la cuenta aparece por cobrar y se divide por ítems con vuelto', async () => {
    const cuentas = (await caja.get('/api/caja/cuentas')).body;
    expect(cuentas.find((x) => x.codigo === codigo)).toMatchObject({ total: 20, saldo: 20, mesas: [mesa.numero] });

    const primero = await caja.post(`/api/caja/cuentas/${codigo}/pagos`, {
      pagos: [{ metodo: 'EFECTIVO', monto: 10, recibido: 20, etiqueta: 'Persona 1', items: [{ pedidoItemId: items[0].id, cantidad: 2 }] }],
    });
    expect(primero.status).toBe(201);
    expect(primero.body).toMatchObject({ saldo: 10, cerrada: false });
    expect(primero.body.emitidos[0].pago.vuelto).toBe(10);
    expect(primero.body.emitidos[0].comprobante.numeroCompleto).toMatch(/^NV01-\d{8}$/);
    expect(primero.body.items[0].pendientes).toBe(2);

    // La mesa sigue ocupada mientras haya saldo
    expect((await mozo.get('/api/salon/mesas')).body.find((m) => m.id === mesa.id).estado).not.toBe('LIBRE');
  });

  test('no se paga dos veces la misma unidad ni más que el saldo', async () => {
    const repetido = await caja.post(`/api/caja/cuentas/${codigo}/pagos`, {
      pagos: [{ metodo: 'YAPE', monto: 15, items: [{ pedidoItemId: items[0].id, cantidad: 3 }] }],
    });
    expect(repetido.status).toBe(400);
    const exceso = await caja.post(`/api/caja/cuentas/${codigo}/pagos`, { pagos: [{ metodo: 'YAPE', monto: 11 }] });
    expect(exceso.status).toBe(400);
    const pocoEfectivo = await caja.post(`/api/caja/cuentas/${codigo}/pagos`, { pagos: [{ metodo: 'EFECTIVO', monto: 10, recibido: 5 }] });
    expect(pocoEfectivo.status).toBe(400);
  });

  test('el último pago con factura cierra la cuenta y libera la mesa', async () => {
    const rucMalo = await caja.post(`/api/caja/cuentas/${codigo}/pagos`, {
      pagos: [{ metodo: 'YAPE', monto: 10, comprobante: { tipo: 'FACTURA', docNumero: '123', razonSocial: 'X' } }],
    });
    expect(rucMalo.status).toBe(400);

    const ok = await caja.post(`/api/caja/cuentas/${codigo}/pagos`, {
      pagos: [{ metodo: 'YAPE', monto: 10, referencia: 'OP-123456', comprobante: { tipo: 'FACTURA', docNumero: '20123456789', razonSocial: 'Turismo Pachía SAC' } }],
    });
    expect(ok.status).toBe(201);
    expect(ok.body).toMatchObject({ estado: 'PAGADO', saldo: 0, cerrada: true });
    expect(ok.body.emitidos[0].comprobante).toMatchObject({ tipo: 'NOTA_VENTA', tipoSolicitado: 'FACTURA', docNumero: '20123456789', igv: 1.53 });
    expect((await mozo.get('/api/salon/mesas')).body.find((m) => m.id === mesa.id).estado).toBe('LIBRE');
    expect((await caja.get('/api/caja/cuentas')).body.some((x) => x.codigo === codigo)).toBe(false);
  });

  test('venta de mostrador: stock, comanda en cocina y entrega cuando está lista', async () => {
    const antes = await vendidoHoy();
    const descuadre = await caja.post('/api/caja/mostrador', { items: [{ productoId: producto.id, cantidad: 2 }], pagos: [{ metodo: 'EFECTIVO', monto: 5 }] });
    expect(descuadre.status).toBe(400);

    const venta = await caja.post('/api/caja/mostrador', { items: [{ productoId: producto.id, cantidad: 2 }], pagos: [{ metodo: 'EFECTIVO', monto: 10, recibido: 10 }] });
    expect(venta.status).toBe(201);
    expect(venta.body).toMatchObject({ canal: 'MOSTRADOR', estado: 'PAGADO', total: 10 });
    expect(await vendidoHoy()).toBe(antes + 2);

    const comanda = (await cocina.get('/api/cocina/comandas')).body.find((x) => x.pedido === venta.body.codigo);
    expect(comanda.canal).toBe('MOSTRADOR');
    expect((await caja.post(`/api/caja/mostrador/${venta.body.codigo}/entregar`)).status).toBe(409);
    await cocina.patch(`/api/cocina/comandas/${comanda.id}/estado`, { estado: 'LISTA' });
    expect((await caja.get('/api/caja/mostrador')).body.some((x) => x.codigo === venta.body.codigo)).toBe(true);
    expect((await caja.post(`/api/caja/mostrador/${venta.body.codigo}/entregar`)).status).toBe(200);
    expect((await caja.get('/api/caja/mostrador')).body.some((x) => x.codigo === venta.body.codigo)).toBe(false);
  });

  test('ingresos y egresos con motivo; no se saca más efectivo del que hay', async () => {
    expect((await caja.post('/api/caja/sesion/movimientos', { tipo: 'EGRESO', monto: 1000, motivo: 'Compra de gas' })).status).toBe(400);
    expect((await caja.post('/api/caja/sesion/movimientos', { tipo: 'EGRESO', monto: 15, motivo: 'Compra de gas' })).status).toBe(201);
    expect((await caja.post('/api/caja/sesion/movimientos', { tipo: 'INGRESO', monto: 5, motivo: 'Sencillo' })).status).toBe(201);
  });

  test('cierre con arqueo: una diferencia exige observación', async () => {
    const estado = (await caja.get('/api/caja/sesion')).body.abierta;
    // 100 inicial + 10 (persona 1) + 10 (mostrador) - 15 + 5 = 110 en efectivo; Yape no entra al cajón
    expect(estado.resumen).toMatchObject({ efectivoEsperado: 110, porMetodo: { EFECTIVO: { total: 20, cantidad: 2 }, YAPE: { total: 10, cantidad: 1 } } });

    expect((await caja.post('/api/caja/sesion/cierre', { efectivoContado: 108 })).status).toBe(400);
    const cierre = await caja.post('/api/caja/sesion/cierre', { efectivoContado: 108, observacion: 'Faltó sencillo' });
    expect(cierre.status).toBe(200);
    expect(cierre.body).toMatchObject({ diferencia: -2, efectivoContado: 108 });
    expect((await caja.get('/api/caja/sesion')).body.abierta).toBeNull();
  });

  test('cocina no tiene acceso a caja', async () => {
    expect((await cocina.get('/api/caja/sesion')).status).toBe(403);
  });
});

describe('Recojo de pedidos web (CU10, RN08)', () => {
  test('solo con código y el día de recojo; entrega con comprobante', async () => {
    const cliente = await prisma.usuario.findUnique({ where: { email: 'cliente@noraweb.local' } });
    const crear = (fecha, codigoRecojo) =>
      prisma.pedido.create({
        data: {
          codigo: `NW-R${Math.random().toString(36).slice(2, 7).toUpperCase()}`,
          canal: 'WEB',
          estado: 'CONFIRMADO',
          clienteId: cliente.id,
          fechaRecojo: instanteLima(fecha, '17:00'),
          codigoRecojo,
          total: 5,
          datosComprobante: { tipo: 'BOLETA', docTipo: 'DNI', docNumero: '45678912' },
          items: { create: { productoId: producto.id, cantidad: 1, precioUnitario: 5 } },
          pagos: { create: { metodo: 'PASARELA', estado: 'APROBADO', monto: 5, referencia: `SIM-${Date.now()}` } },
        },
      });
    const sufijo = Math.random().toString(36).slice(2, 5).toUpperCase().padEnd(3, 'X');
    await crear(HOY, `H${sufijo}AA`);
    await crear(sumarDias(HOY, 1), `M${sufijo}BB`);

    expect((await caja.get('/api/caja/recojos/ZZZZZZ')).status).toBe(404);
    expect((await caja.get(`/api/caja/recojos/M${sufijo}BB`)).status).toBe(409);

    const encontrado = await caja.get(`/api/caja/recojos/H${sufijo}AA`);
    expect(encontrado.body).toMatchObject({ estado: 'CONFIRMADO', total: 5 });
    expect((await caja.get('/api/caja/recojos')).body.some((p) => p.codigoRecojo === `H${sufijo}AA`)).toBe(true);

    expect((await caja.post(`/api/caja/recojos/H${sufijo}AA/entregar`, {})).status).toBe(409); // cocina no lo marcó listo
    const entregado = await caja.post(`/api/caja/recojos/H${sufijo}AA/entregar`, { forzar: true });
    expect(entregado.body).toMatchObject({ estado: 'ENTREGADO' });
    expect(entregado.body.comprobante).toMatchObject({ tipoSolicitado: 'BOLETA', docNumero: '45678912' });
    expect((await caja.post(`/api/caja/recojos/H${sufijo}AA/entregar`, { forzar: true })).status).toBe(409);
  });
});

describe('Reportes (CU15)', () => {
  test('resumen del día con ventas por canal, productos y métodos', async () => {
    const res = await admin.get(`/api/admin/reportes/resumen?desde=${HOY}&hasta=${HOY}`);
    expect(res.status).toBe(200);
    const salon = res.body.canales.find((x) => x.canal === 'SALON');
    const mostrador = res.body.canales.find((x) => x.canal === 'MOSTRADOR');
    expect(salon.total).toBeGreaterThanOrEqual(20);
    expect(mostrador.total).toBeGreaterThanOrEqual(10);
    expect(res.body.productos.find((p) => p.id === producto.id)).toMatchObject({ unidades: 7 }); // 4 salón + 2 mostrador + 1 web
    expect(res.body.ventasPorDia).toHaveLength(1);
    expect(res.body.metodos.find((m) => m.metodo === 'YAPE').total).toBeGreaterThanOrEqual(10);
  });

  test('exporta el detalle a CSV para Excel; solo el administrador', async () => {
    const csv = await admin.get(`/api/admin/reportes/ventas.csv?desde=${HOY}&hasta=${HOY}`);
    expect(csv.status).toBe(200);
    expect(csv.headers['content-type']).toMatch(/text\/csv/);
    expect(csv.text.charCodeAt(0)).toBe(0xfeff);
    expect(csv.text).toContain('Fecha;Pedido;Canal;Producto');
    expect(csv.text).toContain(producto.nombre);

    expect((await caja.get(`/api/admin/reportes/resumen?desde=${HOY}&hasta=${HOY}`)).status).toBe(403);
    expect((await admin.get(`/api/admin/reportes/resumen?desde=${HOY}&hasta=2020-01-01`)).status).toBe(400);
  });
});
