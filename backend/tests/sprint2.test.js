// Integración del Sprint 2: carrito → pedido anticipado → pago (simulador e IPN de Izipay).
// Requiere MySQL levantado y la base sembrada. Crea su propio producto y stock, y borra todo al final.
const { createHmac } = require('node:crypto');

// Clave de prueba para firmar IPN simulados (se define antes de cargar la app)
process.env.IZIPAY_PASSWORD = 'testpassword_pruebas_jest';

const request = require('supertest');
const app = require('../src/app');
const prisma = require('../src/lib/prisma');
const { hoyLima, sumarDias, aFechaDb } = require('../src/lib/fechas');
const { liberarReservasVencidas } = require('../src/modules/pedidos/pedidos.service');

const INICIO = new Date();
const MANANA = sumarDias(hoyLima(), 1);
const HORA = '12:00';
let tokenCliente;
let tokenCocina;
let producto;

async function token(email) {
  const res = await request(app).post('/api/auth/login').send({ email, password: 'Nora2026!' });
  return res.body.token;
}

function crearPedido(cantidad, extra = {}) {
  return request(app)
    .post('/api/pedidos')
    .set('Authorization', `Bearer ${tokenCliente}`)
    .send({ fecha: MANANA, hora: HORA, items: [{ productoId: producto.id, cantidad, corte: 'ESQUINA' }], aceptaTerminos: true, ...extra });
}

const stock = () => prisma.stockDiario.findUnique({ where: { productoId_fecha: { productoId: producto.id, fecha: aFechaDb(MANANA) } } });
const pedidoDb = (codigo) => prisma.pedido.findUnique({ where: { codigo }, include: { pagos: true, comandas: true } });

function ipn(answerObj, clave = process.env.IZIPAY_PASSWORD) {
  const krAnswer = JSON.stringify(answerObj);
  const krHash = createHmac('sha256', clave).update(krAnswer).digest('hex');
  return request(app)
    .post('/api/pagos/izipay/ipn')
    .type('form')
    .send({ 'kr-answer': krAnswer, 'kr-hash': krHash, 'kr-hash-key': 'password', 'kr-hash-algorithm': 'sha256_hmac' });
}

const answerPagado = (codigo, montoCentimos, uuid) => ({
  orderStatus: 'PAID',
  orderDetails: { orderId: codigo, orderTotalAmount: montoCentimos },
  transactions: [{ uuid, paymentMethodType: 'CARD', detailedStatus: 'AUTHORISED' }],
});

beforeAll(async () => {
  [tokenCliente, tokenCocina] = await Promise.all([token('cliente@noraweb.local'), token('cocina@noraweb.local')]);
  const categoria = await prisma.categoria.findFirst({ where: { nombre: 'Pasteles de choclo' } });
  producto = await prisma.producto.create({
    data: { categoriaId: categoria.id, nombre: `Pastel prueba S2 ${Date.now()}`, precio: 7.5, admiteCorte: true },
  });
  await prisma.stockDiario.create({ data: { productoId: producto.id, fecha: aFechaDb(MANANA), cupoPreventa: 5 } });
});

afterAll(async () => {
  const pedidos = await prisma.pedido.findMany({ where: { items: { some: { productoId: producto.id } } }, select: { id: true } });
  const ids = pedidos.map((p) => p.id);
  const pagos = await prisma.pago.findMany({ where: { pedidoId: { in: ids } }, select: { referencia: true } });
  await prisma.eventoPasarela.deleteMany({ where: { transaccionId: { in: pagos.map((p) => p.referencia).filter(Boolean) } } });
  await prisma.auditoria.deleteMany({
    where: { OR: [{ entidad: 'pedido', entidadId: { in: ids } }, { accion: 'IPN_FIRMA_INVALIDA', createdAt: { gte: INICIO } }] },
  });
  await prisma.pago.deleteMany({ where: { pedidoId: { in: ids } } });
  await prisma.pedidoItem.deleteMany({ where: { pedidoId: { in: ids } } });
  await prisma.comanda.deleteMany({ where: { pedidoId: { in: ids } } });
  await prisma.pedido.deleteMany({ where: { id: { in: ids } } });
  await prisma.stockDiario.deleteMany({ where: { productoId: producto.id } });
  await prisma.producto.delete({ where: { id: producto.id } });
  await prisma.$disconnect();
});

describe('Pedido anticipado (CU04) y pago simulado (CU05)', () => {
  test('el catálogo de mañana muestra el cupo de preventa', async () => {
    const res = await request(app).get(`/api/catalogo?fecha=${MANANA}`);
    const p = res.body.categorias.flatMap((c) => c.productos).find((x) => x.id === producto.id);
    expect(p).toMatchObject({ estado: 'DISPONIBLE', disponible: 5 });
  });

  test('solo los clientes crean pedidos web y deben aceptar los términos', async () => {
    const cocina = await request(app)
      .post('/api/pedidos')
      .set('Authorization', `Bearer ${tokenCocina}`)
      .send({ fecha: MANANA, hora: HORA, items: [{ productoId: producto.id, cantidad: 1 }], aceptaTerminos: true });
    expect(cocina.status).toBe(403);
    expect((await crearPedido(1, { aceptaTerminos: false })).status).toBe(400);
  });

  test('reserva el stock, no permite pedir más de lo disponible y el pedido nuevo libera el anterior', async () => {
    const primero = await crearPedido(3);
    expect(primero.status).toBe(201);
    expect(primero.body.pedido).toMatchObject({ estado: 'PENDIENTE_PAGO', total: 22.5 });
    expect(primero.body.pago.proveedor).toBe('simulador');
    expect((await stock()).reservado).toBe(3);

    // 3 reservadas por el primero + 3 → no alcanzan 5… pero el nuevo pedido cancela el anterior
    const segundo = await crearPedido(4);
    expect(segundo.status).toBe(201);
    expect((await pedidoDb(primero.body.pedido.codigo)).estado).toBe('CANCELADO');
    expect((await stock()).reservado).toBe(4);

    // Más de lo que da el cupo para otro día: queda como solicitud para que el negocio la apruebe (RN04)
    const exceso = await crearPedido(6);
    expect(exceso.status).toBe(201);
    expect(exceso.body).toMatchObject({ pedido: { estado: 'SOLICITADO' }, pago: null });
    expect((await stock()).reservado).toBe(4); // la solicitud no reserva nada… y el pedido anterior sigue vivo
    expect((await pedidoDb(segundo.body.pedido.codigo)).estado).toBe('PENDIENTE_PAGO');
  });

  test('pago aprobado: confirma, genera código de recojo y comanda, y pasa la reserva a vendido', async () => {
    const { body } = await crearPedido(2);
    const res = await request(app)
      .post(`/api/pagos/simulador/${body.pedido.codigo}`)
      .set('Authorization', `Bearer ${tokenCliente}`)
      .send({ aprobar: true });
    expect(res.status).toBe(200);
    expect(res.body.estado).toBe('CONFIRMADO');
    expect(res.body.codigoRecojo).toMatch(/^[A-Z0-9]{6}$/);

    const s = await stock();
    expect(s).toMatchObject({ vendido: 2, reservado: 0 });
    const p = await pedidoDb(body.pedido.codigo);
    expect(p.comandas).toHaveLength(1);
    expect(p.pagos.find((pg) => pg.estado === 'APROBADO')).toBeTruthy();
  });

  test('pago rechazado: el intento queda rechazado pero la reserva sigue para reintentar', async () => {
    const { body } = await crearPedido(1);
    await request(app).post(`/api/pagos/simulador/${body.pedido.codigo}`).set('Authorization', `Bearer ${tokenCliente}`).send({ aprobar: false });
    const p = await pedidoDb(body.pedido.codigo);
    expect(p.estado).toBe('PENDIENTE_PAGO');
    expect(p.pagos[0].estado).toBe('RECHAZADO');

    const reintento = await request(app).post(`/api/pedidos/${body.pedido.codigo}/pago`).set('Authorization', `Bearer ${tokenCliente}`);
    expect(reintento.status).toBe(200);
    expect(reintento.body.pago.proveedor).toBe('simulador');
  });

  test('a los 10 minutos sin pago la reserva se libera (RN06)', async () => {
    const antes = await stock();
    const { body } = await crearPedido(1);
    expect((await stock()).reservado).toBe(antes.reservado - 1 + 1); // reemplaza al pendiente anterior
    const liberados = await liberarReservasVencidas(new Date(Date.now() + 11 * 60_000));
    expect(liberados).toBeGreaterThanOrEqual(1);
    const p = await pedidoDb(body.pedido.codigo);
    expect(p.estado).toBe('CANCELADO');
    expect(p.pagos.every((pg) => ['EXPIRADO', 'RECHAZADO'].includes(pg.estado))).toBe(true);
    expect((await stock()).reservado).toBe(0);
  });

  test('otro cliente no ve el pedido', async () => {
    const { body } = await crearPedido(1);
    const otro = await token('caja@noraweb.local'); // personal de caja sí puede verlo
    expect((await request(app).get(`/api/pedidos/${body.pedido.codigo}`).set('Authorization', `Bearer ${otro}`)).status).toBe(200);
    expect((await request(app).get(`/api/pedidos/${body.pedido.codigo}`).set('Authorization', `Bearer ${tokenCocina}`)).status).toBe(404);
    await request(app).post(`/api/pedidos/${body.pedido.codigo}/cancelar`).set('Authorization', `Bearer ${tokenCliente}`);
  });
});

describe('IPN de Izipay', () => {
  test('rechaza una notificación con firma falsa', async () => {
    const { body } = await crearPedido(1);
    const res = await ipn(answerPagado(body.pedido.codigo, 750, 'uuid-falso'), 'otra-clave');
    expect(res.status).toBe(400);
    expect((await pedidoDb(body.pedido.codigo)).estado).toBe('PENDIENTE_PAGO');
  });

  test('confirma con firma válida y es idempotente si llega dos veces', async () => {
    const { body } = await crearPedido(1);
    const uuid = `uuid-${Date.now()}`;
    const vendidoAntes = (await stock()).vendido;

    expect((await ipn(answerPagado(body.pedido.codigo, 750, uuid))).text).toBe('OK');
    expect((await ipn(answerPagado(body.pedido.codigo, 750, uuid))).text).toBe('OK');

    const p = await pedidoDb(body.pedido.codigo);
    expect(p.estado).toBe('CONFIRMADO');
    expect(p.comandas).toHaveLength(1);
    expect((await stock()).vendido).toBe(vendidoAntes + 1);
  });

  test('un monto distinto no confirma el pedido y queda como devolución pendiente', async () => {
    const { body } = await crearPedido(1);
    await ipn(answerPagado(body.pedido.codigo, 100, `uuid-monto-${Date.now()}`));
    const p = await pedidoDb(body.pedido.codigo);
    expect(p.estado).toBe('PENDIENTE_PAGO');
    const alerta = await prisma.auditoria.findFirst({ where: { entidad: 'pedido', entidadId: p.id, accion: 'REEMBOLSO_PENDIENTE' } });
    expect(alerta).not.toBeNull();
    await request(app).post(`/api/pedidos/${body.pedido.codigo}/cancelar`).set('Authorization', `Bearer ${tokenCliente}`);
  });

  test('un pago que llega después del vencimiento revive el pedido si aún hay stock', async () => {
    const { body } = await crearPedido(1);
    await liberarReservasVencidas(new Date(Date.now() + 11 * 60_000));
    expect((await pedidoDb(body.pedido.codigo)).estado).toBe('CANCELADO');

    await ipn(answerPagado(body.pedido.codigo, 750, `uuid-tarde-${Date.now()}`));
    expect((await pedidoDb(body.pedido.codigo)).estado).toBe('CONFIRMADO');
  });
});

describe('Cancelación (RN07)', () => {
  test('con más de 2 horas de anticipación devuelve stock y dinero', async () => {
    const { body } = await crearPedido(1);
    await request(app).post(`/api/pagos/simulador/${body.pedido.codigo}`).set('Authorization', `Bearer ${tokenCliente}`).send({ aprobar: true });
    const vendidoAntes = (await stock()).vendido;

    const res = await request(app).post(`/api/pedidos/${body.pedido.codigo}/cancelar`).set('Authorization', `Bearer ${tokenCliente}`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ estado: 'CANCELADO', reembolsado: true });
    expect((await stock()).vendido).toBe(vendidoAntes - 1);
    const p = await pedidoDb(body.pedido.codigo);
    expect(p.pagos.some((pg) => pg.estado === 'REEMBOLSADO')).toBe(true);
    expect(p.comandas[0].estado).toBe('ANULADA');
  });

  test('"Mis pedidos" lista los pedidos del cliente', async () => {
    const res = await request(app).get('/api/pedidos/mios').set('Authorization', `Bearer ${tokenCliente}`);
    expect(res.status).toBe(200);
    expect(res.body.length).toBeGreaterThan(0);
    expect(res.body[0]).toHaveProperty('codigo');
  });
});
