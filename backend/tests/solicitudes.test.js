// Pedidos para otros días como solicitud (RF04, RN04): el negocio aprueba o rechaza antes de cobrar.
// Requiere MySQL levantado y la base sembrada. Crea su propio producto y borra todo al final.
process.env.PASARELA = 'yape'; // antes de cargar la app

const request = require('supertest');
const app = require('../src/app');
const prisma = require('../src/lib/prisma');
const { hoyLima, sumarDias, aFechaDb } = require('../src/lib/fechas');
const { liberarReservasVencidas } = require('../src/modules/pedidos/pedidos.service');

const DIA = sumarDias(hoyLima(), 3);
let tokenCliente;
let tokenCaja;
let producto;
let configAnterior;

async function token(email) {
  const res = await request(app).post('/api/auth/login').send({ email, password: 'Nora2026!' });
  return res.body.token;
}

const pedir = (cantidad, fecha = DIA) =>
  request(app)
    .post('/api/pedidos')
    .set('Authorization', `Bearer ${tokenCliente}`)
    .send({ fecha, hora: '12:00', items: [{ productoId: producto.id, cantidad }], aceptaTerminos: true });

const caja = (ruta, cuerpo) => request(app).post(`/api/solicitudes/${ruta}`).set('Authorization', `Bearer ${tokenCaja}`).send(cuerpo);
const stock = () => prisma.stockDiario.findUnique({ where: { productoId_fecha: { productoId: producto.id, fecha: aFechaDb(DIA) } } });
const pedidoDb = (codigo) => prisma.pedido.findUnique({ where: { codigo }, include: { pagos: true } });
const estadoEnCatalogo = async (fecha = DIA) => {
  const { body } = await request(app).get(`/api/catalogo?fecha=${fecha}`);
  return body.categorias.flatMap((c) => c.productos).find((p) => p.id === producto.id);
};

beforeAll(async () => {
  [tokenCliente, tokenCaja] = await Promise.all([token('cliente@noraweb.local'), token('caja@noraweb.local')]);
  configAnterior = await prisma.configuracion.findUnique({ where: { clave: 'yape' } });
  await prisma.configuracion.upsert({
    where: { clave: 'yape' },
    update: { valor: { numero: '987654321', titular: 'Nora P.', qrUrl: '' } },
    create: { clave: 'yape', valor: { numero: '987654321', titular: 'Nora P.', qrUrl: '' } },
  });
  const categoria = await prisma.categoria.findFirst({ where: { nombre: 'Pasteles de choclo' } });
  producto = await prisma.producto.create({ data: { categoriaId: categoria.id, nombre: `Pastel prueba solicitud ${Date.now()}`, precio: 9 } });
});

afterAll(async () => {
  const ids = (await prisma.pedido.findMany({ where: { items: { some: { productoId: producto.id } } }, select: { id: true } })).map((p) => p.id);
  await prisma.auditoria.deleteMany({ where: { entidad: 'pedido', entidadId: { in: ids } } });
  await prisma.pago.deleteMany({ where: { pedidoId: { in: ids } } });
  await prisma.pedidoItem.deleteMany({ where: { pedidoId: { in: ids } } });
  await prisma.comanda.deleteMany({ where: { pedidoId: { in: ids } } });
  await prisma.pedido.deleteMany({ where: { id: { in: ids } } });
  await prisma.stockDiario.deleteMany({ where: { productoId: producto.id } });
  await prisma.producto.delete({ where: { id: producto.id } });
  await prisma.configuracion.deleteMany({ where: { clave: 'yape' } });
  if (configAnterior) await prisma.configuracion.create({ data: { clave: 'yape', valor: configAnterior.valor } });
  await prisma.$disconnect();
});

describe('Solicitudes de pedido para otro día', () => {
  test('sin cupo el producto aparece «A pedido» y el pedido queda solicitado, sin cobro ni reserva', async () => {
    expect((await estadoEnCatalogo()).estado).toBe('A_PEDIDO');
    const { body, status } = await pedir(4);
    expect(status).toBe(201);
    expect(body.pago).toBeNull();
    expect(body.pedido).toMatchObject({ estado: 'SOLICITADO', cancelable: true, reservaExpiraAt: null });
    expect(await stock()).toBeNull();
    expect((await pedidoDb(body.pedido.codigo)).pagos).toHaveLength(0);
  });

  test('para hoy sin producción no hay solicitud: solo se vende lo producido', async () => {
    const { status } = await pedir(1, hoyLima());
    expect([400, 409]).toContain(status);
  });

  test('solo la caja o la administración revisan solicitudes', async () => {
    const res = await request(app).get('/api/solicitudes').set('Authorization', `Bearer ${tokenCliente}`);
    expect(res.status).toBe(403);
  });

  test('al aprobar se separa el stock y el cliente tiene un plazo para pagar; luego paga con Yape', async () => {
    const { body } = await pedir(3);
    const { codigo } = body.pedido;
    const pendientes = await request(app).get('/api/solicitudes').set('Authorization', `Bearer ${tokenCaja}`);
    expect(pendientes.body.find((s) => s.codigo === codigo)).toMatchObject({ total: 27 });

    const aprobado = await caja(`${codigo}/aprobar`);
    expect(aprobado.status).toBe(200);
    expect(aprobado.body.estado).toBe('PENDIENTE_PAGO');
    const plazo = new Date(aprobado.body.reservaExpiraAt) - Date.now();
    expect(plazo).toBeGreaterThan(110 * 60_000);
    expect(plazo).toBeLessThanOrEqual(120 * 60_000);
    expect((await caja(`${codigo}/aprobar`)).status).toBe(409);
    expect(await stock()).toMatchObject({ cupoPreventa: 3, reservado: 3 });

    const detalle = await request(app).get(`/api/pedidos/${codigo}`).set('Authorization', `Bearer ${tokenCliente}`);
    expect(detalle.body.aprobadoAt).toBeTruthy();

    // Pagar: la pantalla abre la sesión de Yape y el cliente reporta su operación
    const sesion = await request(app).post(`/api/pedidos/${codigo}/pago`).set('Authorization', `Bearer ${tokenCliente}`);
    expect(sesion.body.pago).toMatchObject({ proveedor: 'yape', monto: 27 });
    const reporte = await request(app)
      .post(`/api/pedidos/${codigo}/yape`)
      .set('Authorization', `Bearer ${tokenCliente}`)
      .send({ operacion: String(Date.now()).slice(-8), pagador: 'Cliente Prueba' });
    expect(reporte.body.estado).toBe('VERIFICANDO_PAGO');
    const confirmado = await request(app).post(`/api/pagos/yape/${codigo}/confirmar`).set('Authorization', `Bearer ${tokenCaja}`);
    expect(confirmado.status).toBe(200);
    expect(await stock()).toMatchObject({ cupoPreventa: 3, reservado: 0, vendido: 3 });
  });

  test('un pedido aprobado sin pagar vence y devuelve lo comprometido', async () => {
    const { body } = await pedir(2);
    const { codigo } = body.pedido;
    await caja(`${codigo}/aprobar`);
    expect(await stock()).toMatchObject({ cupoPreventa: 5, reservado: 2 });
    await prisma.pedido.update({ where: { codigo }, data: { reservaExpiraAt: new Date(Date.now() - 1000) } });
    await liberarReservasVencidas();
    const db = await pedidoDb(codigo);
    expect(db.estado).toBe('CANCELADO');
    expect(db.motivoCancelacion).toMatch(/plazo para pagar el pedido aprobado/);
    expect(await stock()).toMatchObject({ cupoPreventa: 3, reservado: 0 });
  });

  test('rechazar exige motivo, avisa el motivo y no toca el stock', async () => {
    const { body } = await pedir(5);
    const { codigo } = body.pedido;
    expect((await caja(`${codigo}/rechazar`, { motivo: '' })).status).toBe(400);
    expect((await caja(`${codigo}/rechazar`, { motivo: 'No podemos producir esa cantidad' })).status).toBe(200);
    const detalle = await request(app).get(`/api/pedidos/${codigo}`).set('Authorization', `Bearer ${tokenCliente}`);
    expect(detalle.body.estado).toBe('CANCELADO');
    expect(detalle.body.motivoCancelacion).toMatch(/No podemos producir esa cantidad/);
    expect(await stock()).toMatchObject({ cupoPreventa: 3, reservado: 0 });
  });

  test('el cliente puede cancelar su solicitud antes de que la revisen', async () => {
    const { body } = await pedir(1);
    const res = await request(app).post(`/api/pedidos/${body.pedido.codigo}/cancelar`).set('Authorization', `Bearer ${tokenCliente}`);
    expect(res.body.estado).toBe('CANCELADO');
    expect((await caja(`${body.pedido.codigo}/aprobar`)).status).toBe(409);
  });

  test('una solicitud que nadie revisó antes de la hora de recojo se cierra sola', async () => {
    const { body } = await pedir(1);
    await prisma.pedido.update({ where: { codigo: body.pedido.codigo }, data: { fechaRecojo: new Date(Date.now() - 60_000) } });
    await liberarReservasVencidas();
    expect((await pedidoDb(body.pedido.codigo)).estado).toBe('CANCELADO');
  });

  test('con cupo de preventa suficiente se paga al instante, sin aprobación', async () => {
    await prisma.stockDiario.update({ where: { productoId_fecha: { productoId: producto.id, fecha: aFechaDb(DIA) } }, data: { cupoPreventa: 10 } });
    expect((await estadoEnCatalogo()).estado).toBe('DISPONIBLE');
    const { body } = await pedir(2);
    expect(body.pedido.estado).toBe('PENDIENTE_PAGO');
    expect(body.pago).toMatchObject({ proveedor: 'yape' });
    await request(app).post(`/api/pedidos/${body.pedido.codigo}/cancelar`).set('Authorization', `Bearer ${tokenCliente}`);
  });
});
