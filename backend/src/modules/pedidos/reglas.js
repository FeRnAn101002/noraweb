// Reglas puras de pedidos anticipados (RN03, RN04, RN07). Sin base de datos para poder probarlas aisladas.
const { diasEntre, aMinutos, aHora, sumarDias } = require('../../lib/fechas');

const REGLAS_POR_DEFECTO = {
  horaLimiteMismoDia: '16:00', // RN03: pedidos para hoy se aceptan hasta las 4 p. m.
  minutosAnticipacionMinima: 60, // RN03
  diasAnticipacionMaxima: 7, // RN04
  minutosReservaPago: 10, // RN06
  horasPagoAprobado: 2, // RN04: plazo para pagar un pedido aprobado por el negocio
  horasCancelacionConDevolucion: 2, // RN07
  intervaloRecojoMinutos: 30,
};
const HORARIO_POR_DEFECTO = { apertura: '10:00', cierre: '18:00' };

/**
 * Horarios de recojo que se pueden elegir para una fecha.
 * @param {{fecha: string, hoy: string, minutosAhora: number, reglas?: object, horario?: object}} p
 * @returns {{horarios: string[], motivo: string|null}}
 */
function horariosDisponibles({ fecha, hoy, minutosAhora, reglas = REGLAS_POR_DEFECTO, horario = HORARIO_POR_DEFECTO }) {
  const dias = diasEntre(hoy, fecha);
  if (dias < 0) return { horarios: [], motivo: 'La fecha ya pasó' };
  if (dias > reglas.diasAnticipacionMaxima) {
    return { horarios: [], motivo: `Solo se aceptan pedidos hasta el ${sumarDias(hoy, reglas.diasAnticipacionMaxima)}` };
  }

  let desde = aMinutos(horario.apertura);
  const hasta = aMinutos(horario.cierre) - reglas.intervaloRecojoMinutos;

  if (dias === 0) {
    if (minutosAhora > aMinutos(reglas.horaLimiteMismoDia)) {
      return { horarios: [], motivo: `Los pedidos para hoy se aceptan hasta las ${reglas.horaLimiteMismoDia}. Elige otro día` };
    }
    desde = Math.max(desde, minutosAhora + reglas.minutosAnticipacionMinima);
  }

  const horarios = [];
  const paso = reglas.intervaloRecojoMinutos;
  for (let m = Math.ceil(desde / paso) * paso; m <= hasta; m += paso) horarios.push(aHora(m));
  return { horarios, motivo: horarios.length ? null : 'Ya no quedan horarios de recojo para ese día' };
}

// Valida fecha y hora elegidas, y la anticipación propia de cada producto (fuentes enteras: 1 día)
function validarRecojo({ fecha, hora, hoy, minutosAhora, productos, reglas, horario }) {
  const { horarios, motivo } = horariosDisponibles({ fecha, hoy, minutosAhora, reglas, horario });
  if (!horarios.length) return motivo;
  if (!horarios.includes(hora)) return 'Ese horario de recojo ya no está disponible. Elige otro';

  const dias = diasEntre(hoy, fecha);
  const sinAnticipacion = productos.find((p) => p.anticipacionDias > dias);
  if (sinAnticipacion) {
    return `"${sinAnticipacion.nombre}" se encarga con ${sinAnticipacion.anticipacionDias} día(s) de anticipación`;
  }
  return null;
}

// RN07: cancelación con devolución hasta N horas antes del recojo
function puedeCancelarConDevolucion({ fechaRecojo, ahora, reglas = REGLAS_POR_DEFECTO }) {
  return fechaRecojo.getTime() - ahora.getTime() >= reglas.horasCancelacionConDevolucion * 3_600_000;
}

module.exports = { REGLAS_POR_DEFECTO, HORARIO_POR_DEFECTO, horariosDisponibles, validarRecojo, puedeCancelarConDevolucion };
