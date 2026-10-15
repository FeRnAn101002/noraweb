// Integración del Sprint 3: mesas, pedidos en salón y pantalla de cocina.
// Requiere MySQL levantado y la base sembrada. Usa mesas y un producto propios, y borra todo al final.
const request = require('supertest');
const app = require('../src/app');
const prisma = require('../src/lib/prisma');
const { hoyLima, aFechaDb, instanteLima, sumarDias } = require('../src/lib/fechas');
const { siguienteNumeroComanda } = require('../src/modules/cocina/comandas');

const INICIO = new Date();
const HOY = hoyLima();
let mozo;
let mozo2;
let cocina;
let producto;
let mesas = [];

const login = async (email) => (await request(app).post('/api/auth/login').send({ email, password: 'Nora2026!' })).body.token;
const como = (token) => ({
  get: (url) => request(app).get(url).set('Authorization', `Bearer ${token}`),
  post: (url, body) => request(app).post(url).set('Authorization', `Bearer ${token}`).send(body),
  patch: (url, body) => request(app).patch(url).set('Authorization', `Bearer ${token}`).send(body),
  del: (url) => request(app).delete(url).set('Authorization', `Bearer ${token}`),
});
const stockHoy = async () => (await prisma.stockDiario.findUnique({ where: { productoId_fecha: { productoId: producto.id, fecha: aFechaDb(HOY) } } })).vendido;

beforeAll(async () => {
  [mozo, mozo2, cocina] = (await Promise.all(['mozo1@noraweb.local', 'mozo2@noraweb.local', 'cocina@noraweb.local'].map(login))).map(como);
  const categoria = await prisma.categoria.findFirst({ where: { nombre: 'Humitas' } });
  producto = await prisma.producto.create({ data: { categoriaId: categoria.id, nombre: `Humita prueba S3 ${Date.now()}`, precio: 4, admiteCorte: false } });
  await prisma.stockDiario.create({ data: { productoId: producto.id, fecha: aFechaDb(HOY), produccion: 10 } });
  const base = 900 + Math.floor(Math.random() * 50);
  mesas = await Promise.all([0, 1, 2, 3].map((i) => prisma.mesa.create({ data: { numero: base + i * 100, capacidad: 4, zona: 'Prueba' } })));
});

afterAll(async () => {
  const pedidos = await prisma.pedido.findMany({
    where: { OR: [{ mesas: { some: { mesaId: { in: mesas.map((m) => m.id) } } } }, { items: { some: { productoId: producto.id } } }, { createdAt: { gte: INICIO }, canal: 'SALON', items: { none: {} } }] },
    select: { id: true },
  });
  const ids = pedidos.map((p) => p.id);
  await prisma.auditoria.deleteMany({ where: { entidad: 'pedido', entidadId: { in: ids } } });
  await prisma.pago.deleteMany({ where: { pedidoId: { in: ids } } });
  await prisma.pedidoItem.deleteMany({ where: { pedidoId: { in: ids } } });
  await prisma.comanda.deleteMany({ where: { pedidoId: { in: ids } } });
  await prisma.pedidoMesa.deleteMany({ where: { pedidoId: { in: ids } } });
  await prisma.pedido.deleteMany({ where: { id: { in: ids } } });
  await prisma.mesa.deleteMany({ where: { id: { in: mesas.map((m) => m.id) } } });
  await prisma.stockDiario.deleteMany({ where: { productoId: producto.id } });
  await prisma.producto.delete({ where: { id: producto.id } });
  await prisma.$disconnect();
});

describe('Mesas (CU07, RN11)', () => {
  test('abrir, no permitir ocuparla dos veces y unir otra mesa', async () => {
    const [a, b, c] = mesas;
    const abierta = await mozo.post('/api/salon/pedidos', { mesaIds: [a.id], comensales: 3 });
    expect(abierta.status).toBe(201);
    expect(abierta.body.mesas).toEqual([a.numero]);

    expect((await mozo2.post('/api/salon/pedidos', { mesaIds: [a.id] })).status).toBe(409);

    const unida = await mozo.post(`/api/salon/pedidos/${abierta.body.codigo}/mesas`, { mesaId: b.id });
    expect(unida.body.mesas).toEqual([a.numero, b.numero]);

    const plano = await mozo.get('/api/salon/mesas');
    const estado = (m) => plano.body.find((x) => x.id === m.id).estado;
    expect(estado(a)).toBe('OCUPADA');
    expect(estado(b)).toBe('OCUPADA');
    expect(estado(c)).toBe('LIBRE');

    // Separar y liberar (sin consumo)
    const separada = await mozo.del(`/api/salon/pedidos/${abierta.body.codigo}/mesas/${b.id}`);
    expect(separada.body.mesas).toEqual([a.numero]);
    expect((await mozo.post(`/api/salon/pedidos/${abierta.body.codigo}/liberar`)).status).toBe(204);
    expect((await mozo.get('/api/salon/mesas')).body.find((x) => x.id === a.id).estado).toBe('LIBRE');
  });

  test('dos mozos abriendo la misma mesa a la vez: solo uno lo logra', async () => {
    const mesa = mesas[3];
    const [r1, r2] = await Promise.all([mozo.post('/api/salon/pedidos', { mesaIds: [mesa.id] }), mozo2.post('/api/salon/pedidos', { mesaIds: [mesa.id] })]);
    expect([r1.status, r2.status].sort()).toEqual([201, 409]);
    const ganador = r1.status === 201 ? r1 : r2;
    await mozo.post(`/api/salon/pedidos/${ganador.body.codigo}/liberar`);
  });

  test('solo mozos y caja usan el salón', async () => {
    expect((await cocina.get('/api/salon/mesas')).status).toBe(403);
  });
});

describe('Pedido en salón (CU08, RF11, RF12, RF17)', () => {
  let codigo;

  test('enviar a cocina descuenta stock y crea la comanda; sin stock suficiente no envía nada', async () => {
    codigo = (await mozo.post('/api/salon/pedidos', { mesaIds: [mesas[2].id] })).body.codigo;
    const antes = await stockHoy();

    const ronda = await mozo.post(`/api/salon/pedidos/${codigo}/comandas`, { items: [{ productoId: producto.id, cantidad: 3, nota: 'sin ají' }] });
    expect(ronda.status).toBe(201);
    expect(ronda.body.total).toBe(12);
    expect(ronda.body.comandas).toHaveLength(1);
    expect(ronda.body.comandas[0]).toMatchObject({ estado: 'NUEVA' });
    expect(await stockHoy()).toBe(antes + 3);

    const exceso = await mozo.post(`/api/salon/pedidos/${codigo}/comandas`, { items: [{ productoId: producto.id, cantidad: 50 }] });
    expect(exceso.status).toBe(409);
    expect(await stockHoy()).toBe(antes + 3);
    expect((await mozo.get(`/api/salon/pedidos/${codigo}`)).body.comandas).toHaveLength(1);
  });

  test('no se puede liberar una mesa con consumo', async () => {
    expect((await mozo.post(`/api/salon/pedidos/${codigo}/liberar`)).status).toBe(409);
  });

  test('anular con motivo devuelve el stock si cocina no empezó y queda en auditoría', async () => {
    const detalle = (await mozo.get(`/api/salon/pedidos/${codigo}`)).body;
    const item = detalle.comandas[0].items[0];
    const antes = await stockHoy();

    expect((await mozo.post(`/api/salon/items/${item.id}/anular`, { cantidad: 1 })).status).toBe(400); // sin motivo
    const anulado = await mozo.post(`/api/salon/items/${item.id}/anular`, { cantidad: 1, motivo: 'El cliente cambió de opinión' });
    expect(anulado.status).toBe(200);
    expect(anulado.body).toMatchObject({ total: 8, stockDevuelto: true });
    expect(await stockHoy()).toBe(antes - 1);

    const pedidoId = (await prisma.pedido.findUnique({ where: { codigo } })).id;
    const registro = await prisma.auditoria.findFirst({ where: { entidad: 'pedido', entidadId: pedidoId, accion: 'ANULAR_ITEM' } });
    expect(registro).toMatchObject({ motivo: 'El cliente cambió de opinión' });
  });

  test('cocina avanza la comanda; el mozo la sirve; ya empezada no se edita y anular no devuelve stock', async () => {
    const comandaId = (await mozo.get(`/api/salon/pedidos/${codigo}`)).body.comandas[0].id;

    const tablero = await cocina.get('/api/cocina/comandas');
    expect(tablero.body.find((c) => c.id === comandaId)).toMatchObject({ canal: 'SALON', mesas: [mesas[2].numero] });

    expect((await cocina.patch(`/api/cocina/comandas/${comandaId}/estado`, { estado: 'EN_PREPARACION' })).body.estado).toBe('EN_PREPARACION');

    const item = (await mozo.get(`/api/salon/pedidos/${codigo}`)).body.comandas[0].items[0];
    expect((await mozo.patch(`/api/salon/items/${item.id}`, { nota: 'bien caliente', motivo: 'Pedido del cliente' })).status).toBe(409);

    expect((await mozo.post(`/api/salon/comandas/${comandaId}/servida`)).status).toBe(409); // aún no está lista
    expect((await cocina.patch(`/api/cocina/comandas/${comandaId}/estado`, { estado: 'LISTA' })).body.estado).toBe('LISTA');
    expect((await cocina.patch(`/api/cocina/comandas/${comandaId}/estado`, { estado: 'LISTA' })).status).toBe(409);

    const plano = await mozo.get('/api/salon/mesas');
    expect(plano.body.find((m) => m.id === mesas[2].id).estado).toBe('PLATOS_LISTOS');

    const servida = await mozo.post(`/api/salon/comandas/${comandaId}/servida`);
    expect(servida.body.comandas[0].estado).toBe('ENTREGADA');
    expect((await cocina.get('/api/cocina/comandas')).body.some((c) => c.id === comandaId)).toBe(false);

    const antes = await stockHoy();
    const anulado = await mozo.post(`/api/salon/items/${item.id}/anular`, { motivo: 'Se cayó el plato' });
    expect(anulado.body.stockDevuelto).toBe(false);
    expect(await stockHoy()).toBe(antes);
  });

  test('pedir la cuenta marca la mesa para caja', async () => {
    await mozo.post(`/api/salon/pedidos/${codigo}/comandas`, { items: [{ productoId: producto.id, cantidad: 1 }] });
    const cuenta = await mozo.post(`/api/salon/pedidos/${codigo}/cuenta`);
    expect(cuenta.body.cuentaSolicitadaAt).toBeTruthy();
    expect((await mozo.get('/api/salon/mesas')).body.find((m) => m.id === mesas[2].id).estado).toBe('CUENTA');
  });

  test('cocina no puede usar el salón y el mozo no puede usar cocina', async () => {
    expect((await mozo.get('/api/cocina/comandas')).status).toBe(403);
  });
});

describe('Pedidos web en cocina', () => {
  test('aparecen solo el día de recojo y pasan a "Listo" cuando cocina termina', async () => {
    const cliente = await prisma.usuario.findUnique({ where: { email: 'cliente@noraweb.local' } });
    const crear = async (fecha) => {
      const p = await prisma.pedido.create({
        data: {
          codigo: `NW-T${Math.random().toString(36).slice(2, 7).toUpperCase()}`,
          canal: 'WEB',
          estado: 'CONFIRMADO',
          clienteId: cliente.id,
          fechaRecojo: instanteLima(fecha, '17:30'),
          total: 4,
          items: { create: { productoId: producto.id, cantidad: 1, precioUnitario: 4 } },
        },
        include: { items: true },
      });
      const comanda = await prisma.$transaction(async (tx) =>
        tx.comanda.create({ data: { pedidoId: p.id, numero: await siguienteNumeroComanda(tx), items: { connect: [{ id: p.items[0].id }] } } }),
      );
      return { pedido: p, comanda };
    };

    const hoy = await crear(HOY);
    const manana = await crear(sumarDias(HOY, 1));
    const tablero = (await cocina.get('/api/cocina/comandas')).body;
    expect(tablero.some((c) => c.id === hoy.comanda.id && c.canal === 'WEB' && c.cliente === cliente.nombres)).toBe(true);
    expect(tablero.some((c) => c.id === manana.comanda.id)).toBe(false);

    await cocina.patch(`/api/cocina/comandas/${hoy.comanda.id}/estado`, { estado: 'LISTA' });
    expect((await prisma.pedido.findUnique({ where: { id: hoy.pedido.id } })).estado).toBe('LISTO');

    // Si se vuelve atrás por error, el pedido deja de estar listo
    await cocina.patch(`/api/cocina/comandas/${hoy.comanda.id}/estado`, { estado: 'EN_PREPARACION' });
    expect((await prisma.pedido.findUnique({ where: { id: hoy.pedido.id } })).estado).toBe('CONFIRMADO');
  });
});
