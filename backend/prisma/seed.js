// Datos de ejemplo de Pastel de Choclo y Humitas Nora para desarrollo local.
// Es idempotente: se puede ejecutar varias veces (npm run db:seed).
// Precios de pasteles y humitas: FD01, Tabla 2. Bebidas y fuentes enteras: valores
// de referencia que la propietaria debe confirmar.

const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');
const { hoyLima, aFechaDb, sumarDias } = require('../src/lib/fechas');
const { codigoPedido, codigoRecojo } = require('../src/lib/codigos');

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

const CATEGORIAS = [
  { nombre: 'Pasteles de choclo', orden: 1 },
  { nombre: 'Humitas', orden: 2 },
  { nombre: 'Bebidas', orden: 3 },
  { nombre: 'Fuentes enteras (por encargo)', orden: 4 },
];

// clave interna → datos del producto
const PRODUCTOS = {
  pastelDulce: {
    categoria: 'Pasteles de choclo', nombre: 'Pastel de choclo dulce', precio: 7.0, orden: 1, admiteCorte: true,
    descripcion: 'Porción de pastel de choclo tradicional de Pachía, con pasas y un toque de canela.',
  },
  pastelSalado: {
    categoria: 'Pasteles de choclo', nombre: 'Pastel de choclo salado con pollo', precio: 8.0, orden: 2, admiteCorte: true,
    descripcion: 'Porción de pastel de choclo relleno de pollo.',
  },
  humitaDulce: {
    categoria: 'Humitas', nombre: 'Humita dulce', precio: 3.5, orden: 1,
    descripcion: 'Humita de choclo dulce envuelta en panca.',
  },
  humitaSalada: {
    categoria: 'Humitas', nombre: 'Humita salada con queso de cabra', precio: 4.5, orden: 2,
    descripcion: 'Humita salada rellena de queso de cabra.',
  },
  chicha: { categoria: 'Bebidas', nombre: 'Chicha morada (vaso)', precio: 3.5, orden: 1, tipoStock: 'CONTINUO', stockActual: 60 },
  cafe: { categoria: 'Bebidas', nombre: 'Café pasado', precio: 3.0, orden: 2, tipoStock: 'CONTINUO', stockActual: 40 },
  gaseosa: { categoria: 'Bebidas', nombre: 'Gaseosa personal', precio: 3.5, orden: 3, tipoStock: 'CONTINUO', stockActual: 36 },
  agua: { categoria: 'Bebidas', nombre: 'Agua mineral', precio: 2.5, orden: 4, tipoStock: 'CONTINUO', stockActual: 24 },
  fuenteDulce: {
    categoria: 'Fuentes enteras (por encargo)', nombre: 'Fuente entera de pastel dulce (12 porciones)', precio: 84.0, orden: 1,
    base: 'pastelDulce', porcionesPorUnidad: 12, anticipacionDias: 1,
    descripcion: 'Fuente completa para compartir. Se encarga con un día de anticipación.',
  },
  fuenteSalada: {
    categoria: 'Fuentes enteras (por encargo)', nombre: 'Fuente entera de pastel salado (12 porciones)', precio: 96.0, orden: 2,
    base: 'pastelSalado', porcionesPorUnidad: 12, anticipacionDias: 1,
    descripcion: 'Fuente completa con pollo. Se encarga con un día de anticipación.',
  },
};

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

const CONFIGURACION = {
  // Razón social, RUC y dirección exacta los completa la propietaria en Administración → Negocio
  'negocio': {
    nombre: 'Pastel de Choclo y Humitas Nora',
    razonSocial: '',
    ruc: '',
    direccion: 'Pachía, Tacna',
    telefono: '',
    email: 'contacto@noraweb.local',
    emailReclamos: 'reclamos@noraweb.local',
    horario: { apertura: '10:00', cierre: '18:00' },
  },
  // Feriados nacionales (no cuentan en el plazo de 15 días hábiles del Libro de Reclamaciones).
  // Verificar cada año con la publicación oficial en El Peruano.
  'feriados': {
    fechas: [
      '2026-10-08', '2026-11-01', '2026-12-08', '2026-12-09', '2026-12-25',
      '2027-01-01', '2027-03-25', '2027-03-26', '2027-05-01', '2027-06-07', '2027-06-29', '2027-07-23',
      '2027-07-28', '2027-07-29', '2027-08-06', '2027-08-30', '2027-10-08', '2027-11-01', '2027-12-08',
      '2027-12-09', '2027-12-25',
    ],
  },
  'reglas.pedidos': {
    horaLimiteMismoDia: '16:00', // RN03
    minutosAnticipacionMinima: 60, // RN03
    diasAnticipacionMaxima: 7, // RN04
    minutosReservaPago: 10, // RN06
    horasCancelacionConDevolucion: 2, // RN07
    intervaloRecojoMinutos: 30,
  },
  'facturacion': {
    habilitada: false, // piloto: se sigue usando el sistema de facturación vigente
    proveedor: null,
    montoMinimoDniBoleta: 700,
  },
  'impresion': {
    modo: 'navegador', // navegador | agente
    anchoMm: 80,
    imprimirComandaAutomaticamente: false,
  },
};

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
      estado: 'CONFIRMADO',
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
