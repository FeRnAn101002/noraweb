// Integración del Sprint 1: stock del día (CU12), productos (CU13) y usuarios (CU14).
// Requiere MySQL levantado y la base sembrada. Crea sus propios datos y los borra al final.
const fs = require('node:fs');
const path = require('node:path');
const request = require('supertest');
const app = require('../src/app');
const prisma = require('../src/lib/prisma');
const { hoyLima, sumarDias, aFechaDb } = require('../src/lib/fechas');
const { descontarStock } = require('../src/modules/stock/inventario');
const { RAIZ_SUBIDAS } = require('../src/lib/subidas');

const sufijo = Date.now();
const creados = { productos: [], usuarios: [], imagenes: [] };
let tokenAdmin;
let tokenCocina;
let tokenMozo;
let categoriaId;

async function token(email, password = 'Nora2026!') {
  const res = await request(app).post('/api/auth/login').send({ email, password });
  return res.body.token;
}

async function crearProducto(datos = {}) {
  const res = await request(app)
    .post('/api/admin/productos')
    .set('Authorization', `Bearer ${tokenAdmin}`)
    .send({ categoriaId, nombre: `Producto prueba ${sufijo}-${creados.productos.length}`, precio: 5.5, ...datos });
  if (res.status === 201) creados.productos.push(res.body.id);
  return res;
}

beforeAll(async () => {
  [tokenAdmin, tokenCocina, tokenMozo] = await Promise.all([
    token('admin@noraweb.local'),
    token('cocina@noraweb.local'),
    token('mozo1@noraweb.local'),
  ]);
  categoriaId = (await prisma.categoria.findFirst({ where: { nombre: 'Humitas' } })).id;
});

afterAll(async () => {
  const productos = creados.productos;
  const usuarios = creados.usuarios;
  const filasStock = await prisma.stockDiario.findMany({ where: { productoId: { in: productos } }, select: { id: true } });
  await prisma.auditoria.deleteMany({
    where: {
      OR: [
        { entidad: 'producto', entidadId: { in: productos } },
        { entidad: 'stock_diario', entidadId: { in: filasStock.map((f) => f.id) } },
        { entidad: 'usuario', entidadId: { in: usuarios } },
      ],
    },
  });
  await prisma.stockDiario.deleteMany({ where: { productoId: { in: productos } } });
  await prisma.producto.deleteMany({ where: { id: { in: productos } } });
  await prisma.usuario.deleteMany({ where: { id: { in: usuarios } } });
  for (const url of creados.imagenes) fs.rmSync(path.join(RAIZ_SUBIDAS, url.replace('/uploads/', '')), { force: true });
  await prisma.$disconnect();
});

describe('Stock del día (CU12)', () => {
  test('cocina ve el stock del día; el mozo no tiene acceso', async () => {
    const ok = await request(app).get('/api/stock/dia').set('Authorization', `Bearer ${tokenCocina}`);
    expect(ok.status).toBe(200);
    expect(ok.body.fecha).toBe(hoyLima());
    expect(ok.body.diarios.some((d) => d.nombre === 'Pastel de choclo dulce')).toBe(true);
    expect(ok.body.diarios.some((d) => d.nombre.startsWith('Fuente entera'))).toBe(false);

    const prohibido = await request(app).get('/api/stock/dia').set('Authorization', `Bearer ${tokenMozo}`);
    expect(prohibido.status).toBe(403);
  });

  test('registro único por día (RN01) y ajuste del administrador con motivo', async () => {
    const { body: producto } = await crearProducto();

    const registro = await request(app)
      .post('/api/stock/dia/produccion')
      .set('Authorization', `Bearer ${tokenCocina}`)
      .send({ items: [{ productoId: producto.id, produccion: 10 }] });
    expect(registro.status).toBe(201);
    expect(registro.body.diarios.find((d) => d.productoId === producto.id)).toMatchObject({ produccion: 10, disponible: 10 });

    const repetido = await request(app)
      .post('/api/stock/dia/produccion')
      .set('Authorization', `Bearer ${tokenCocina}`)
      .send({ items: [{ productoId: producto.id, produccion: 12 }] });
    expect(repetido.status).toBe(409);

    const ajusteCocina = await request(app)
      .patch(`/api/stock/dia/${producto.id}`)
      .set('Authorization', `Bearer ${tokenCocina}`)
      .send({ produccion: 8, motivo: 'Se quemó una fuente' });
    expect(ajusteCocina.status).toBe(403);

    const sinMotivo = await request(app)
      .patch(`/api/stock/dia/${producto.id}`)
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send({ produccion: 8 });
    expect(sinMotivo.status).toBe(400);

    const ajuste = await request(app)
      .patch(`/api/stock/dia/${producto.id}`)
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send({ produccion: 8, motivo: 'Se quemó una fuente' });
    expect(ajuste.status).toBe(200);

    const auditoria = await prisma.auditoria.findFirst({ where: { accion: 'AJUSTE_PRODUCCION', motivo: 'Se quemó una fuente' }, orderBy: { id: 'desc' } });
    expect(auditoria.datos).toMatchObject({ antes: 10, despues: 8 });
  });

  test('no se puede registrar menos de lo ya vendido', async () => {
    const { body: producto } = await crearProducto();
    await prisma.stockDiario.create({ data: { productoId: producto.id, fecha: aFechaDb(hoyLima()), vendido: 4 } });

    const res = await request(app)
      .post('/api/stock/dia/produccion')
      .set('Authorization', `Bearer ${tokenCocina}`)
      .send({ items: [{ productoId: producto.id, produccion: 3 }] });
    expect(res.status).toBe(400);
  });

  test('dos ventas simultáneas no pueden sobrevender (RF11)', async () => {
    const { body: producto } = await crearProducto();
    await prisma.stockDiario.create({ data: { productoId: producto.id, fecha: aFechaDb(hoyLima()), produccion: 5 } });

    const vender = () =>
      prisma.$transaction((tx) => descontarStock(tx, { productoId: producto.id, fecha: hoyLima(), cantidad: 3 }));
    const resultados = await Promise.allSettled([vender(), vender()]);

    expect(resultados.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(resultados.find((r) => r.status === 'rejected').reason.status).toBe(409);
    const fila = await prisma.stockDiario.findFirst({ where: { productoId: producto.id } });
    expect(fila.vendido).toBe(3);
  });

  test('cupos de preventa solo dentro de la ventana de 7 días', async () => {
    const { body: producto } = await crearProducto();
    const manana = sumarDias(hoyLima(), 1);

    const ok = await request(app)
      .put(`/api/stock/preventa/${manana}`)
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send({ items: [{ productoId: producto.id, cupoPreventa: 20 }] });
    expect(ok.status).toBe(200);
    const fila = ok.body.productos.find((p) => p.productoId === producto.id);
    expect(fila.dias.find((d) => d.fecha === manana).cupoPreventa).toBe(20);

    const lejos = await request(app)
      .put(`/api/stock/preventa/${sumarDias(hoyLima(), 30)}`)
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send({ items: [{ productoId: producto.id, cupoPreventa: 5 }] });
    expect(lejos.status).toBe(400);
  });
});

describe('Productos (CU13)', () => {
  test('rechaza precio cero o negativo', async () => {
    const res = await crearProducto({ precio: 0 });
    expect(res.status).toBe(400);
  });

  test('crea, cambia precio con auditoría y evita nombres repetidos', async () => {
    const { body: producto, status } = await crearProducto({ precio: 6 });
    expect(status).toBe(201);

    const cambio = await request(app)
      .patch(`/api/admin/productos/${producto.id}`)
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send({ precio: 6.5 });
    expect(cambio.status).toBe(200);
    expect(cambio.body.precio).toBe(6.5);
    const auditoria = await prisma.auditoria.findFirst({ where: { entidad: 'producto', entidadId: producto.id, accion: 'CAMBIO_PRECIO' } });
    expect(auditoria).not.toBeNull();

    const repetido = await crearProducto({ nombre: producto.nombre });
    expect(repetido.status).toBe(409);
  });

  test('sube imagen JPG/PNG/WebP y rechaza otros archivos', async () => {
    const { body: producto } = await crearProducto();
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      'base64',
    );

    const ok = await request(app)
      .post(`/api/admin/productos/${producto.id}/imagen`)
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .attach('imagen', png, { filename: 'foto.png', contentType: 'image/png' });
    expect(ok.status).toBe(200);
    expect(ok.body.imagenUrl).toMatch(/^\/uploads\/productos\/.+\.png$/);
    creados.imagenes.push(ok.body.imagenUrl);

    const servida = await request(app).get(ok.body.imagenUrl);
    expect(servida.status).toBe(200);

    const malo = await request(app)
      .post(`/api/admin/productos/${producto.id}/imagen`)
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .attach('imagen', Buffer.from('hola'), { filename: 'nota.txt', contentType: 'text/plain' });
    expect(malo.status).toBe(400);

    // Un archivo que dice ser PNG pero no lo es también se rechaza
    const falso = await request(app)
      .post(`/api/admin/productos/${producto.id}/imagen`)
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .attach('imagen', Buffer.from('<script>alert(1)</script>'), { filename: 'falso.png', contentType: 'image/png' });
    expect(falso.status).toBe(400);
  });

  test('solo el administrador gestiona productos', async () => {
    const res = await request(app).get('/api/admin/productos').set('Authorization', `Bearer ${tokenCocina}`);
    expect(res.status).toBe(403);
  });
});

describe('Usuarios (CU14)', () => {
  test('alta con clave temporal obligatoria de cambiar', async () => {
    const email = `cocina.prueba.${sufijo}@noraweb.local`;
    const alta = await request(app)
      .post('/api/admin/usuarios')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send({ nombres: 'Ayudante de prueba', email, rol: 'COCINA' });
    expect(alta.status).toBe(201);
    creados.usuarios.push(alta.body.usuario.id);
    expect(alta.body.claveTemporal).toMatch(/^[A-Za-z]{4}\d{4}$/);

    const login = await request(app).post('/api/auth/login').send({ email, password: alta.body.claveTemporal });
    expect(login.body.usuario.debeCambiarClave).toBe(true);

    const bloqueado = await request(app).get('/api/stock/dia').set('Authorization', `Bearer ${login.body.token}`);
    expect(bloqueado.status).toBe(403);

    const debil = await request(app)
      .post('/api/auth/cambiar-clave')
      .set('Authorization', `Bearer ${login.body.token}`)
      .send({ actual: alta.body.claveTemporal, nueva: 'sololetras' });
    expect(debil.status).toBe(400);

    const cambio = await request(app)
      .post('/api/auth/cambiar-clave')
      .set('Authorization', `Bearer ${login.body.token}`)
      .send({ actual: alta.body.claveTemporal, nueva: 'Choclo2026' });
    expect(cambio.status).toBe(200);

    const permitido = await request(app).get('/api/stock/dia').set('Authorization', `Bearer ${cambio.body.token}`);
    expect(permitido.status).toBe(200);

    // Al desactivarlo, su sesión deja de funcionar de inmediato
    await request(app)
      .patch(`/api/admin/usuarios/${alta.body.usuario.id}`)
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send({ activo: false });
    const inactivo = await request(app).get('/api/stock/dia').set('Authorization', `Bearer ${cambio.body.token}`);
    expect(inactivo.status).toBe(401);
  });

  test('correo repetido y rol de cliente no permitidos', async () => {
    const repetido = await request(app)
      .post('/api/admin/usuarios')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send({ nombres: 'Otra', email: 'caja@noraweb.local', rol: 'CAJERO' });
    expect(repetido.status).toBe(409);

    const cliente = await request(app)
      .post('/api/admin/usuarios')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send({ nombres: 'Cliente', email: `c.${sufijo}@noraweb.local`, rol: 'CLIENTE' });
    expect(cliente.status).toBe(400);
  });

  test('el administrador no puede desactivarse a sí mismo', async () => {
    const yo = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${tokenAdmin}`);
    const res = await request(app)
      .patch(`/api/admin/usuarios/${yo.body.id}`)
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send({ activo: false });
    expect(res.status).toBe(400);
  });
});
