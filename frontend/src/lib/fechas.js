// Fechas en hora de Lima (el negocio opera en UTC-5)
const ZONA = 'America/Lima';

export const hoyLima = () => new Intl.DateTimeFormat('en-CA', { timeZone: ZONA }).format(new Date());

export function sumarDias(iso, dias) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

const fmtCorto = new Intl.DateTimeFormat('es-PE', { weekday: 'short', day: 'numeric', timeZone: 'UTC' });
const fmtLargo = new Intl.DateTimeFormat('es-PE', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const mayuscula = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// "Hoy", "Mañana" o "Sáb 17"
export function etiquetaDia(iso) {
  const hoy = hoyLima();
  if (iso === hoy) return 'Hoy';
  if (iso === sumarDias(hoy, 1)) return 'Mañana';
  return mayuscula(fmtCorto.format(new Date(`${iso}T00:00:00Z`)).replace('.', ''));
}

export const fechaLarga = (iso) => mayuscula(fmtLargo.format(new Date(`${iso}T00:00:00Z`)));

// Fecha y hora de recojo (instante ISO) en Lima
export const fechaHoraLima = (instante) =>
  mayuscula(new Intl.DateTimeFormat('es-PE', { dateStyle: 'full', timeStyle: 'short', timeZone: ZONA }).format(new Date(instante)));

// Solo la hora (p. ej. "4:30 p. m.") de un instante, en Lima
export const horaLima = (instante) => new Intl.DateTimeFormat('es-PE', { timeStyle: 'short', timeZone: ZONA }).format(new Date(instante));
