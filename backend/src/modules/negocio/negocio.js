// Datos del negocio usados en la Hoja de Reclamación, términos, privacidad y comprobantes.
// Se guardan en configuracion.negocio y los edita el administrador.
const { obtenerConfig } = require('../../lib/configuracion');

const NEGOCIO_POR_DEFECTO = {
  nombre: 'Pastel de Choclo y Humitas Nora',
  razonSocial: '',
  ruc: '',
  direccion: 'Pachía, Tacna',
  telefono: '',
  email: '',
  emailReclamos: '', // a dónde llega el aviso de cada reclamo nuevo
  horario: { apertura: '10:00', cierre: '18:00' },
};

const obtenerNegocio = () => obtenerConfig('negocio', NEGOCIO_POR_DEFECTO);

// Feriados nacionales (no cuentan para el plazo de 15 días hábiles)
async function obtenerFeriados() {
  const { fechas } = await obtenerConfig('feriados', { fechas: [] });
  return Array.isArray(fechas) ? fechas : [];
}

module.exports = { NEGOCIO_POR_DEFECTO, obtenerNegocio, obtenerFeriados };
