// Pago con Yape confirmado en caja: reporte del cliente, verificación, rechazo y vencimiento.
// Requiere MySQL levantado y la base sembrada. Crea su propio producto y stock, y borra todo al final.
process.env.PASARELA = 'yape'; // antes de cargar la app

const request = require('supertest');
const app = require('../src/app');
const prisma = require('../src/lib/prisma');
const { hoyLima, sumarDias, aFechaDb } = require('../src/lib/fechas');
const { liberarReservasVencidas } = require('../src/modules/pedidos/pedidos.service');

const MANANA = sumarDias(hoyLima(), 1);
const OPERACION = String(Date.now()).slice(-8);
let tokenCliente;
let tokenCaja;
let producto;
let configAnterior;

async function token(email) {
  const res = await request(app).post('/api/auth/login').send({ email, password: 'Nora2026!' });
  return res.body.token;
}

const crearPedido = (cantidad = 1) =>
  request(app)
    .post('/api/pedidos')
    .set('Authorization', `Bearer ${tokenCliente}`)
    .send({ fecha: MANANA, hora: '12:00', items: [{ productoId: producto.id, cantidad }], aceptaTerminos: true });

const reportar = (codigo, operacion = OPERACION) =>
  request(app).post(`/api/pedidos/${codigo}/yape`).set('Authorization', `Bearer ${tokenCliente}`).send({ operacion, pagador: 'Cliente Prueba' });

const caja = (ruta, cuerpo) => request(app).post(`/api/pagos/yape/${ruta}`).set('Authorization', `Bearer ${tokenCaja}`).send(cuerpo);
const stock = () => prisma.stockDiario.findUnique({ where: { productoId_fecha: { productoId: producto.id, fecha: aFechaDb(MANANA) } } });
const pedidoDb = (codigo) => prisma.pedido.findUnique({ where: { codigo }, include: { pagos: { orderBy: { id: 'desc' } }, comandas: true } });

beforeAll(async () => {
  [tokenCliente, tokenCaja] = await Promise.all([token('cliente@noraweb.local'), token('caja@noraweb.local')]);
  configAnterior = await prisma.configuracion.findUnique({ where: { clave: 'yape' } });
  await prisma.configuracion.deleteMany({ where: { clave: 'yape' } });
  const categoria = await prisma.categoria.findFirst({ where: { nombre: 'Pasteles de choclo' } });
  producto = await prisma.producto.create({ data: { categoriaId: categoria.id, nombre: `Pastel prueba Yape ${Date.now()}`, precio: 8 } });
  await prisma.stockDiario.create({ data: { productoId: producto.id, fecha: aFechaDb(MANANA), cupoPreventa: 10 } });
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

describe('Pago con Yape verificado en caja', () => {
  test('sin número de Yape configurado no se puede pagar y el stock se libera', async () => {
    const res = await crearPedido(2);
    expect(res.status).toBe(503);
    expect((await stock()).reservado).toBe(0);
  });

  test('flujo completo: reportar, rechazar, corregir y confirmar', async () => {
    await prisma.configuracion.create({ data: { clave: 'yape', valor: { numero: '987654321', titular: 'Nora P.', qrUrl: '' } } });

    const { body, status } = await crearPedido(2);
    expect(status).toBe(201);
    expect(body.pago).toMatchObject({ proveedor: 'yape', numero: '987654321', monto: 16 });
    const { codigo } = body.pedido;

    expect((await reportar(codigo, '12ab')).status).toBe(400);
    expect((await request(app).get('/api/pagos/yape/pendientes').set('Authorization', `Bearer ${tokenCliente}`)).status).toBe(403);

    const reporte = await reportar(codigo);
    expect(reporte.status).toBe(200);
    expect(reporte.body.estado).toBe('VERIFICANDO_PAGO');
    expect(reporte.body.cancelable).toBe(false);
    expect((await reportar(codigo)).status).toBe(409);

    // No vence mientras se verifica, ni el cliente puede cancelarlo
    await liberarReservasVencidas(new Date(Date.now() + 3_600_000));
    expect((await pedidoDb(codigo)).estado).toBe('VERIFICANDO_PAGO');
    expect((await request(app).post(`/api/pedidos/${codigo}/cancelar`).set('Authorization', `Bearer ${tokenCliente}`)).status).toBe(409);

    const pendientes = await request(app).get('/api/pagos/yape/pendientes').set('Authorization', `Bearer ${tokenCaja}`);
    expect(pendientes.body.find((p) => p.codigo === codigo)).toMatchObject({ total: 16, operacion: OPERACION, pagador: 'Cliente Prueba' });

    // Rechazo: vuelve a esperar pago con el motivo visible para el cliente
    expect((await caja(`${codigo}/rechazar`, { motivo: 'No aparece el pago en Yape' })).status).toBe(200);
    const rechazado = await request(app).get(`/api/pedidos/${codigo}`).set('Authorization', `Bearer ${tokenCliente}`);
    expect(rechazado.body.estado).toBe('PENDIENTE_PAGO');
    expect(rechazado.body.pago).toMatchObject({ estado: 'RECHAZADO', observacion: 'No aparece el pago en Yape' });
    expect(rechazado.body.reservaExpiraAt).toBeTruthy();

    // Corrige y la caja confirma: pasa a cocina con código de recojo
    expect((await reportar(codigo)).status).toBe(200);
    const confirmado = await caja(`${codigo}/confirmar`);
    expect(confirmado.status).toBe(200);
    expect(confirmado.body.codigoRecojo).toMatch(/^[A-Z0-9]{6}$/);
    expect((await caja(`${codigo}/confirmar`)).status).toBe(409);

    const db = await pedidoDb(codigo);
    expect(db.estado).toBe('CONFIRMADO');
    expect(db.comandas).toHaveLength(1);
    expect(db.pagos[0]).toMatchObject({ metodo: 'YAPE', estado: 'APROBADO', referencia: OPERACION });
    expect(await stock()).toMatchObject({ reservado: 0, vendido: 2 });
  });

  test('el mismo número de operación no sirve para otro pedido', async () => {
    const { body } = await crearPedido(1);
    expect((await reportar(body.pedido.codigo)).status).toBe(409);
    await request(app).post(`/api/pedidos/${body.pedido.codigo}/cancelar`).set('Authorization', `Bearer ${tokenCliente}`);
  });

  test('si yapeó justo al vencer el tiempo, se vuelve a separar el stock', async () => {
    const { body } = await crearPedido(3);
    const { codigo } = body.pedido;
    await prisma.pedido.update({ where: { codigo }, data: { reservaExpiraAt: new Date(Date.now() - 1000) } });
    await liberarReservasVencidas();
    expect((await pedidoDb(codigo)).estado).toBe('CANCELADO');
    expect((await stock()).reservado).toBe(0);

    const res = await reportar(codigo, `9${OPERACION}`);
    expect(res.status).toBe(200);
    expect(res.body.estado).toBe('VERIFICANDO_PAGO');
    expect((await stock()).reservado).toBe(3);
  });
});
