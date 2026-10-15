// Pruebas de integración: requieren MySQL levantado (docker compose up -d) y la base sembrada.
const request = require('supertest');
const app = require('../src/app');
const prisma = require('../src/lib/prisma');

afterAll(() => prisma.$disconnect());

describe('API NoraWeb', () => {
  test('GET /api/health responde ok con la base de datos', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.db).toBe('ok');
  });

  test('GET /api/catalogo devuelve categorías con disponibilidad', async () => {
    const res = await request(app).get('/api/catalogo');
    expect(res.status).toBe(200);
    const productos = res.body.categorias.flatMap((c) => c.productos);
    const dulce = productos.find((p) => p.nombre === 'Pastel de choclo dulce');
    expect(dulce).toMatchObject({ precio: 7, admiteCorte: true });
    expect(productos.find((p) => p.nombre === 'Humita dulce').estado).toBe('AGOTADO');
  });

  test('login con credenciales del seed devuelve token y rol', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'cocina@noraweb.local', password: 'Nora2026!' });
    expect(res.status).toBe(200);
    expect(res.body.usuario.rol).toBe('COCINA');

    const me = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${res.body.token}`);
    expect(me.body.email).toBe('cocina@noraweb.local');
  });

  test('login con PIN para el personal', async () => {
    const res = await request(app).post('/api/auth/login-pin').send({ email: 'mozo1@noraweb.local', pin: '4444' });
    expect(res.status).toBe(200);
    expect(res.body.usuario.rol).toBe('MOZO');
  });

  test('registro exige aceptar la política de privacidad', async () => {
    const res = await request(app).post('/api/auth/registro').send({
      nombres: 'Prueba', email: `p${Date.now()}@test.local`, celular: '912345678', password: '12345678', aceptaPrivacidad: false,
    });
    expect(res.status).toBe(400);
  });

  test('rutas protegidas rechazan peticiones sin token', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.status).toBe(401);
  });
});
