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

// Suma días hábiles (sin sábados, domingos ni feriados 'YYYY-MM-DD'): plazo del Libro de Reclamaciones
function sumarDiasHabiles(isoDia, dias, feriados = []) {
  const noHabiles = new Set(feriados);
  let actual = isoDia;
  let contados = 0;
  while (contados < dias) {
    actual = sumarDias(actual, 1);
    const diaSemana = aFechaDb(actual).getUTCDay();
    if (diaSemana !== 0 && diaSemana !== 6 && !noHabiles.has(actual)) contados++;
  }
  return actual;
}

// Días hábiles que faltan desde hoy hasta una fecha (negativo si ya venció)
function diasHabilesHasta(desde, hasta, feriados = []) {
  if (hasta === desde) return 0;
  const signo = hasta > desde ? 1 : -1;
  const [a, b] = signo === 1 ? [desde, hasta] : [hasta, desde];
  const noHabiles = new Set(feriados);
  let n = 0;
  for (let d = sumarDias(a, 1); d <= b; d = sumarDias(d, 1)) {
    const diaSemana = aFechaDb(d).getUTCDay();
    if (diaSemana !== 0 && diaSemana !== 6 && !noHabiles.has(d)) n++;
  }
  return n * signo;
}

module.exports = {
  ZONA,
  hoyLima,
  aFechaDb,
  sumarDias,
  diasEntre,
  minutosAhoraLima,
  aMinutos,
  aHora,
  instanteLima,
  sumarDiasHabiles,
  diasHabilesHasta,
};
