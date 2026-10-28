// Catálogo y configuración comunes al entorno local (seed.js) y a producción (produccion.js).
// Precios de pasteles y humitas: FD01, Tabla 2. Bebidas y fuentes enteras: valores
// de referencia que la propietaria debe confirmar.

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

module.exports = { CATEGORIAS, PRODUCTOS, CONFIGURACION };
