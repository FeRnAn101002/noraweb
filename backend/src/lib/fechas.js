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

module.exports = { ZONA, hoyLima, aFechaDb, sumarDias };
