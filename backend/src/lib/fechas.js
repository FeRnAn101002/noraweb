// El negocio opera en hora de Lima (UTC-5, sin horario de verano).
const ZONA = 'America/Lima';

// 'YYYY-MM-DD' del día actual en Lima
function hoyLima(base = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: ZONA }).format(base);
}

// Convierte 'YYYY-MM-DD' al valor que Prisma espera para columnas @db.Date
function aFechaDb(isoDia) {
  return new Date(`${isoDia}T00:00:00.000Z`);
}

function sumarDias(isoDia, dias) {
  const d = aFechaDb(isoDia);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

// Días entre dos fechas 'YYYY-MM-DD' (b - a)
function diasEntre(a, b) {
  return Math.round((aFechaDb(b) - aFechaDb(a)) / 86_400_000);
}

// Hora actual en Lima como minutos desde la medianoche
function minutosAhoraLima(base = new Date()) {
  const [h, m] = new Intl.DateTimeFormat('en-GB', { timeZone: ZONA, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .format(base)
    .split(':')
    .map(Number);
  return h * 60 + m;
}

const aMinutos = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};
const aHora = (min) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

// Instante exacto de una fecha y hora de Lima (UTC-5 todo el año)
function instanteLima(isoDia, hhmm) {
  return new Date(`${isoDia}T${hhmm}:00-05:00`);
}

module.exports = { ZONA, hoyLima, aFechaDb, sumarDias, diasEntre, minutosAhoraLima, aMinutos, aHora, instanteLima };
