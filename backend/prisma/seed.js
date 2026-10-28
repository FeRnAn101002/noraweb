// Datos de ejemplo de Pastel de Choclo y Humitas Nora para desarrollo local.
// Es idempotente: se puede ejecutar varias veces (npm run db:seed).

const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');
const { hoyLima, aFechaDb, sumarDias } = require('../src/lib/fechas');
const { codigoPedido, codigoRecojo } = require('../src/lib/codigos');

const { CATEGORIAS, PRODUCTOS, CONFIGURACION } = require('./datos-base');

const prisma = new PrismaClient();

// Credenciales SOLO para el entorno local (también listadas en el README)
const CLAVE_PRUEBA = 'Nora2026!';
const USUARIOS = [
  { email: 'admin@noraweb.local', nombres: 'Nora (Administradora)', rol: 'ADMIN', pin: '1111' },
  { email: 'caja@noraweb.local', nombres: 'Rosa (Caja)', rol: 'CAJERO', pin: '2222' },
  { email: 'cocina@noraweb.local', nombres: 'Carmen (Cocina)', rol: 'COCINA', pin: '3333' },
  { email: 'mozo1@noraweb.local', nombres: 'Juan (Mozo)', rol: 'MOZO', pin: '4444' },
  { email: 'mozo2@noraweb.local', nombres: 'Pedro (Mozo)', rol: 'MOZO', pin: '5555' },
  { email: 'cliente@noraweb.local', nombres: 'Cliente Demo', rol: 'CLIENTE', celular: '987654321' },
];

// Producción de hoy (un día de semana tranquilo). La humita dulce se simula agotada para ver RN02.
const PRODUCCION_HOY = {
  pastelDulce: { produccion: 48, vendido: 0 },
  pastelSalado: { produccion: 24, vendido: 0 },
  humitaDulce: { produccion: 30, vendido: 30 },
  humitaSalada: { produccion: 30, vendido: 0 },
};

// Cupo de preventa web por día (fines de semana más alto)
function cupoPreventa(clave, esFinDeSemana) {
  const cupos = {
    pastelDulce: esFinDeSemana ? 60 : 12,
    pastelSalado: esFinDeSemana ? 15 : 6,
    humitaDulce: esFinDeSemana ? 25 : 8,
    humitaSalada: esFinDeSemana ? 25 : 8,
  };
  return cupos[clave];
}

async function main() {
  const hoy = hoyLima();
  console.log(`Sembrando datos de ejemplo (hoy en Lima: ${hoy})…`);

  // Usuarios
  const passwordHash = await bcrypt.hash(CLAVE_PRUEBA, 10);
  const usuarios = {};
  for (const u of USUARIOS) {
    const data = {
      nombres: u.nombres,
      rol: u.rol,
      celular: u.celular ?? null,
      passwordHash,
      pinHash: u.pin ? await bcrypt.hash(u.pin, 10) : null,
      consentimientoAt: u.rol === 'CLIENTE' ? new Date() : null,
      activo: true,
    };
    usuarios[u.email] = await prisma.usuario.upsert({ where: { email: u.email }, update: data, create: { email: u.email, ...data } });
  }

  // Categorías
  const categorias = {};
  for (const c of CATEGORIAS) {
    categorias[c.nombre] = await prisma.categoria.upsert({ where: { nombre: c.nombre }, update: { orden: c.orden }, create: c });
  }

  // Productos (los derivados después de sus productos base)
  const productos = {};
  const claves = Object.keys(PRODUCTOS).sort((a, b) => Number(!!PRODUCTOS[a].base) - Number(!!PRODUCTOS[b].base));
  for (const clave of claves) {
    const p = PRODUCTOS[clave];
    const data = {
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
    };
    const existente = await prisma.producto.findFirst({ where: { nombre: p.nombre } });
    if (existente) {
      // Al re-ejecutar no se toca stockActual: ya incluye lo descontado por los pedidos demo
      const { stockActual: _ignorado, ...cambios } = data;
      productos[clave] = await prisma.producto.update({ where: { id: existente.id }, data: cambios });
    } else {
      productos[clave] = await prisma.producto.create({ data });
    }
  }

  // Stock: hoy con producción registrada y los próximos 7 días con cupo de preventa
  for (let d = 0; d <= 7; d++) {
    const dia = sumarDias(hoy, d);
    const diaSemana = aFechaDb(dia).getUTCDay(); // 0 = domingo
    const esFinDeSemana = diaSemana === 0 || diaSemana === 6;
    for (const clave of Object.keys(PRODUCCION_HOY)) {
      const producto = productos[clave];
      const cupo = cupoPreventa(clave, esFinDeSemana);
      const produccion = d === 0 ? PRODUCCION_HOY[clave].produccion : null;
      // Al re-ejecutar no se toca "vendido": debe seguir cuadrando con los pedidos existentes
      await prisma.stockDiario.upsert({
        where: { productoId_fecha: { productoId: producto.id, fecha: aFechaDb(dia) } },
        update: { produccion, cupoPreventa: cupo },
        create: {
          productoId: producto.id,
          fecha: aFechaDb(dia),
          produccion,
          cupoPreventa: cupo,
          vendido: d === 0 ? PRODUCCION_HOY[clave].vendido : 0,
          reservado: 0,
        },
      });
    }
  }

  // Mesas del salón (cantidad de referencia, ajustar al local real)
  for (let numero = 1; numero <= 12; numero++) {
    await prisma.mesa.upsert({
      where: { numero },
      update: {},
      create: { numero, capacidad: numero <= 8 ? 4 : 6, zona: numero <= 8 ? 'Salón' : 'Terraza' },
    });
  }

  // Series de comprobantes (B002/F002 para no cruzarse con el sistema de facturación vigente)
  for (const s of [
    { tipo: 'NOTA_VENTA', serie: 'NV01' },
    { tipo: 'BOLETA', serie: 'B002' },
    { tipo: 'FACTURA', serie: 'F002' },
    { tipo: 'NOTA_CREDITO', serie: 'BC02' },
  ]) {
    await prisma.serieComprobante.upsert({ where: { serie: s.serie }, update: { tipo: s.tipo }, create: s });
  }

  // Configuración
  for (const [clave, valor] of Object.entries(CONFIGURACION)) {
    await prisma.configuracion.upsert({ where: { clave }, update: { valor }, create: { clave, valor } });
  }

  // Pedidos de demostración (solo si aún no hay pedidos)
  if ((await prisma.pedido.count()) === 0) {
    await sembrarPedidosDemo({ hoy, productos, usuarios });
  }

  console.log('Listo. Usuarios de prueba en el README (sección "Usuarios de prueba").');
}

async function sembrarPedidosDemo({ hoy, productos, usuarios }) {
  const fechaHoy = aFechaDb(hoy);

  async function descontar(clave, cantidad) {
    await prisma.stockDiario.update({
      where: { productoId_fecha: { productoId: productos[clave].id, fecha: fechaHoy } },
      data: { vendido: { increment: cantidad } },
    });
  }

  // 1) Pedido web pagado, para recoger hoy a las 13:00 (hora de Lima = UTC-5)
  const itemsWeb = [
    { clave: 'pastelDulce', cantidad: 2, corte: 'ESQUINA' },
    { clave: 'humitaSalada', cantidad: 2 },
  ];
  const totalWeb = itemsWeb.reduce((t, i) => t + PRODUCTOS[i.clave].precio * i.cantidad, 0);
  const pedidoWeb = await prisma.pedido.create({
    data: {
      codigo: codigoPedido(),
      canal: 'WEB',
      estado: 'CONFIRMADO',
      clienteId: usuarios['cliente@noraweb.local'].id,
      fechaRecojo: new Date(`${hoy}T13:00:00-05:00`),
      codigoRecojo: codigoRecojo(),
      total: totalWeb,
      items: {
        create: itemsWeb.map((i) => ({
          productoId: productos[i.clave].id,
          cantidad: i.cantidad,
          precioUnitario: PRODUCTOS[i.clave].precio,
          corte: i.corte ?? null,
        })),
      },
      pagos: { create: { metodo: 'PASARELA', estado: 'APROBADO', monto: totalWeb, referencia: 'SANDBOX-DEMO-0001' } },
    },
    include: { items: true },
  });
  await prisma.comanda.create({
    data: { pedidoId: pedidoWeb.id, numero: 1, items: { connect: pedidoWeb.items.map((i) => ({ id: i.id })) } },
  });
  for (const i of itemsWeb) await descontar(i.clave, i.cantidad);

  // 2) Mesas 4 y 5 unidas, atendidas por el mozo Juan, con una comanda en cocina
  const mesas = await prisma.mesa.findMany({ where: { numero: { in: [4, 5] } } });
  const itemsSalon = [
    { clave: 'pastelDulce', cantidad: 2, corte: 'ESQUINA' },
    { clave: 'pastelSalado', cantidad: 1, corte: 'CENTRO' },
    { clave: 'humitaSalada', cantidad: 2, nota: 'una sin ají' },
    { clave: 'chicha', cantidad: 3 },
  ];
  const totalSalon = itemsSalon.reduce((t, i) => t + PRODUCTOS[i.clave].precio * i.cantidad, 0);
  const pedidoSalon = await prisma.pedido.create({
    data: {
      codigo: codigoPedido(),
      canal: 'SALON',
      estado: 'ABIERTO',
      mozoId: usuarios['mozo1@noraweb.local'].id,
      total: totalSalon,
      mesas: { create: mesas.map((m) => ({ mesaId: m.id })) },
      items: {
        create: itemsSalon.map((i) => ({
          productoId: productos[i.clave].id,
          cantidad: i.cantidad,
          precioUnitario: PRODUCTOS[i.clave].precio,
          corte: i.corte ?? null,
          nota: i.nota ?? null,
        })),
      },
    },
    include: { items: true },
  });
  await prisma.comanda.create({
    data: { pedidoId: pedidoSalon.id, numero: 2, items: { connect: pedidoSalon.items.map((i) => ({ id: i.id })) } },
  });
  for (const i of itemsSalon) {
    if (PRODUCTOS[i.clave].tipoStock === 'CONTINUO') {
      await prisma.producto.update({ where: { id: productos[i.clave].id }, data: { stockActual: { decrement: i.cantidad } } });
    } else {
      await descontar(i.clave, i.cantidad);
    }
  }

  console.log(`Pedidos demo: web ${pedidoWeb.codigo} (S/ ${totalWeb.toFixed(2)}) y salón mesas 4+5 (S/ ${totalSalon.toFixed(2)}).`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
