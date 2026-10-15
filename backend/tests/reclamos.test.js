// Sprint 2b: Libro de Reclamaciones virtual y datos del negocio.
// Requiere MySQL levantado y la base sembrada. Borra los reclamos que crea.
const request = require('supertest');
const app = require('../src/app');
const prisma = require('../src/lib/prisma');
const { sumarDiasHabiles, diasHabilesHasta, hoyLima } = require('../src/lib/fechas');

const INICIO = new Date();
let tokenAdmin;
let tokenCocina;

const reclamoValido = (cambios = {}) => ({
  tipo: 'RECLAMO',
  nombres: 'María Quispe Prueba',
  docTipo: 'DNI',
  docNumero: '45678912',
  domicilio: 'Av. Bolognesi 123, Tacna',
  email: 'maria.prueba@noraweb.local',
  telefono: '952123456',
  bienTipo: 'PRODUCTO',
  bienDescripcion: 'Pastel de choclo dulce (2 porciones)',
  montoReclamado: 14,
  numeroPedido: 'NW-ABC234',
  detalle: 'El pedido se entregó frío y con un corte distinto al solicitado.',
  pedidoCliente: 'Cambio de producto o devolución del monto.',
  respuestaPor: 'CORREO',
  declaracion: true,
  ...cambios,
});

beforeAll(async () => {
  const login = (email) => request(app).post('/api/auth/login').send({ email, password: 'Nora2026!' });
  tokenAdmin = (await login('admin@noraweb.local')).body.token;
  tokenCocina = (await login('cocina@noraweb.local')).body.token;
});

afterAll(async () => {
  const reclamos = await prisma.reclamo.findMany({ where: { createdAt: { gte: INICIO } }, select: { id: true } });
  const ids = reclamos.map((r) => r.id);
  await prisma.auditoria.deleteMany({ where: { entidad: 'reclamo', entidadId: { in: ids } } });
  await prisma.reclamo.deleteMany({ where: { id: { in: ids } } });
  await prisma.$disconnect();
});

describe('días hábiles (plazo de 15 días, Ley 31435)', () => {
  test('salta fines de semana y feriados', () => {
    // Jueves 15/10/2026 + 15 días hábiles = jueves 05/11/2026 (sin feriados)
    expect(sumarDiasHabiles('2026-10-15', 15)).toBe('2026-11-05');
    // Con el feriado del 01/11 (domingo) no cambia; con uno en día hábil se corre un día
    expect(sumarDiasHabiles('2026-10-15', 15, ['2026-11-01'])).toBe('2026-11-05');
    expect(sumarDiasHabiles('2026-10-15', 15, ['2026-10-20'])).toBe('2026-11-06');
  });

  test('cuenta los días hábiles restantes (negativo si venció)', () => {
    expect(diasHabilesHasta('2026-10-15', '2026-10-19')).toBe(2); // vie 16 y lun 19
    expect(diasHabilesHasta('2026-10-19', '2026-10-15')).toBe(-2);
    expect(diasHabilesHasta('2026-10-15', '2026-10-15')).toBe(0);
  });
});

describe('Hoja de Reclamación virtual', () => {
  test('registra con código correlativo y fecha límite de 15 días hábiles', async () => {
    const res = await request(app).post('/api/reclamos').send(reclamoValido());
    expect(res.status).toBe(201);
    expect(res.body.codigo).toMatch(/^R-\d{4}-\d{6}$/);
    const feriados = (await prisma.configuracion.findUnique({ where: { clave: 'feriados' } }))?.valor?.fechas ?? [];
    expect(res.body.fechaLimite).toBe(sumarDiasHabiles(hoyLima(), 15, feriados));
  });

  test('valida datos obligatorios y la declaración', async () => {
    const sinDeclaracion = await request(app).post('/api/reclamos').send(reclamoValido({ declaracion: false }));
    expect(sinDeclaracion.status).toBe(400);

    const dniMalo = await request(app).post('/api/reclamos').send(reclamoValido({ docNumero: '1234' }));
    expect(dniMalo.status).toBe(400);
    expect(dniMalo.body.detalles.some((d) => d.campo === 'docNumero')).toBe(true);

    const sinDetalle = await request(app).post('/api/reclamos').send(reclamoValido({ detalle: 'mal' }));
    expect(sinDetalle.status).toBe(400);
  });

  test('un menor de edad debe indicar a su padre, madre o apoderado', async () => {
    const sinApoderado = await request(app).post('/api/reclamos').send(reclamoValido({ menorEdad: true }));
    expect(sinApoderado.status).toBe(400);
    expect(sinApoderado.body.detalles.some((d) => d.campo === 'apoderado')).toBe(true);

    const conApoderado = await request(app).post('/api/reclamos').send(reclamoValido({ menorEdad: true, apoderado: 'Rosa Quispe' }));
    expect(conApoderado.status).toBe(201);
  });

  test('el administrador ve los pendientes y responde una sola vez; cocina no tiene acceso', async () => {
    const { body } = await request(app).post('/api/reclamos').send(reclamoValido({ tipo: 'QUEJA', bienTipo: 'SERVICIO', bienDescripcion: 'Atención en caja' }));

    expect((await request(app).get('/api/admin/reclamos').set('Authorization', `Bearer ${tokenCocina}`)).status).toBe(403);

    const lista = await request(app).get('/api/admin/reclamos?estado=PENDIENTE').set('Authorization', `Bearer ${tokenAdmin}`);
    const reclamo = lista.body.find((r) => r.codigo === body.codigo);
    expect(reclamo).toMatchObject({ estado: 'PENDIENTE', tipo: 'QUEJA' });
    expect(reclamo.diasHabilesRestantes).toBe(15);

    const corta = await request(app).post(`/api/admin/reclamos/${reclamo.id}/respuesta`).set('Authorization', `Bearer ${tokenAdmin}`).send({ respuesta: 'Ok' });
    expect(corta.status).toBe(400);

    const respuesta = 'Lamentamos lo ocurrido. Reforzamos la capacitación del personal de caja para los fines de semana.';
    const ok = await request(app).post(`/api/admin/reclamos/${reclamo.id}/respuesta`).set('Authorization', `Bearer ${tokenAdmin}`).send({ respuesta });
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({ estado: 'RESPONDIDO', correoEnviado: true, respondidoPor: 'Nora (Administradora)' });

    const otraVez = await request(app).post(`/api/admin/reclamos/${reclamo.id}/respuesta`).set('Authorization', `Bearer ${tokenAdmin}`).send({ respuesta });
    expect(otraVez.status).toBe(409);
  });
});

describe('Datos del negocio', () => {
  test('son públicos sin exponer el correo interno de reclamos', async () => {
    const res = await request(app).get('/api/negocio');
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('nombre');
    expect(res.body).not.toHaveProperty('emailReclamos');
  });

  test('solo el administrador los edita y el RUC se valida', async () => {
    const actual = (await request(app).get('/api/admin/negocio').set('Authorization', `Bearer ${tokenAdmin}`)).body.negocio;
    const rucMalo = await request(app).put('/api/admin/negocio').set('Authorization', `Bearer ${tokenAdmin}`).send({ ...actual, ruc: '123' });
    expect(rucMalo.status).toBe(400);
    const cocina = await request(app).put('/api/admin/negocio').set('Authorization', `Bearer ${tokenCocina}`).send(actual);
    expect(cocina.status).toBe(403);
    const ok = await request(app).put('/api/admin/negocio').set('Authorization', `Bearer ${tokenAdmin}`).send(actual);
    expect(ok.status).toBe(200);
    await prisma.auditoria.deleteMany({ where: { accion: 'EDITAR_NEGOCIO', createdAt: { gte: INICIO } } });
  });
});
