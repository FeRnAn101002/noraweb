// Datos iniciales para producción: catálogo, mesas, series, configuración del negocio y la cuenta
// de la administradora. Sin usuarios de prueba ni pedidos de demostración.
// Es idempotente y nunca pisa lo que la propietaria ya cambió desde Administración.
//
// Uso (en el servidor, con backend/.env de producción):
//   ADMIN_EMAIL=... ADMIN_NOMBRE="..." ADMIN_CLAVE=... node prisma/produccion.js

const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');
require('../src/config/env');
const { CATEGORIAS, PRODUCTOS, CONFIGURACION } = require('./datos-base');

const prisma = new PrismaClient();

// Datos del negocio tal como figuran en sus comprobantes electrónicos (Nubefact)
const NEGOCIO = {
  ...CONFIGURACION.negocio,
  razonSocial: 'Pastel de Choclo Nora',
  ruc: '10706583241',
  direccion: 'Distrito Pachía S/N, Tacna',
  horario: { apertura: '10:30', cierre: '18:30' },
  email: process.env.ADMIN_EMAIL ?? '',
  emailReclamos: process.env.ADMIN_EMAIL ?? '',
};

async function main() {
  const { ADMIN_EMAIL, ADMIN_NOMBRE, ADMIN_CLAVE } = process.env;
  if (!ADMIN_EMAIL || !ADMIN_CLAVE || ADMIN_CLAVE.length < 10) {
    throw new Error('Define ADMIN_EMAIL y ADMIN_CLAVE (mínimo 10 caracteres) para crear la cuenta de administración');
  }

  // Administradora: debe cambiar la clave en su primer ingreso (CU14)
  const existente = await prisma.usuario.findUnique({ where: { email: ADMIN_EMAIL } });
  if (!existente) {
    await prisma.usuario.create({
      data: {
        email: ADMIN_EMAIL,
        nombres: ADMIN_NOMBRE || 'Administración',
        rol: 'ADMIN',
        passwordHash: await bcrypt.hash(ADMIN_CLAVE, 10),
        debeCambiarClave: true,
        activo: true,
      },
    });
    console.log(`Cuenta de administración creada: ${ADMIN_EMAIL}`);
  }

  const categorias = {};
  for (const c of CATEGORIAS) {
    categorias[c.nombre] = await prisma.categoria.upsert({ where: { nombre: c.nombre }, update: {}, create: c });
  }

  // Productos solo si no existen (precios y fotos se ajustan luego desde Administración → Productos)
  const productos = {};
  const claves = Object.keys(PRODUCTOS).sort((a, b) => Number(!!PRODUCTOS[a].base) - Number(!!PRODUCTOS[b].base));
  for (const clave of claves) {
    const p = PRODUCTOS[clave];
    productos[clave] =
      (await prisma.producto.findFirst({ where: { nombre: p.nombre } })) ??
      (await prisma.producto.create({
        data: {
          categoriaId: categorias[p.categoria].id,
          nombre: p.nombre,
          descripcion: p.descripcion ?? null,
          precio: p.precio,
          tipoStock: p.tipoStock ?? 'DIARIO',
          stockActual: p.stockActual ?? null,
          admiteCorte: p.admiteCorte ?? false,
          productoBaseId: p.base ? productos[p.base].id : null,
          porcionesPorUnidad: p.porcionesPorUnidad ?? 1,
          anticipacionDias: p.anticipacionDias ?? 0,
          orden: p.orden,
          activo: true,
        },
      }));
  }

  // Mesas de referencia: se ajustan al local real desde Administración
  for (let numero = 1; numero <= 12; numero++) {
    await prisma.mesa.upsert({
      where: { numero },
      update: {},
      create: { numero, capacidad: numero <= 8 ? 4 : 6, zona: numero <= 8 ? 'Salón' : 'Terraza' },
    });
  }

  // Series propias de NoraWeb: B001 la usa el sistema de facturación vigente (Nubefact)
  for (const s of [
    { tipo: 'NOTA_VENTA', serie: 'NV01' },
    { tipo: 'BOLETA', serie: 'B002' },
    { tipo: 'FACTURA', serie: 'F002' },
    { tipo: 'NOTA_CREDITO', serie: 'BC02' },
  ]) {
    await prisma.serieComprobante.upsert({ where: { serie: s.serie }, update: {}, create: s });
  }

  const configuracion = { ...CONFIGURACION, negocio: NEGOCIO };
  for (const [clave, valor] of Object.entries(configuracion)) {
    await prisma.configuracion.upsert({ where: { clave }, update: {}, create: { clave, valor } });
  }

  console.log('Datos iniciales de producción listos.');
}

main()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
