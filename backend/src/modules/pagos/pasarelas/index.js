// Selección de la pasarela activa (IPasarelaPago del SAD): agregar otra (Niubiz, Culqi…) es crear
// un adaptador con la misma interfaz: crearSesion, verificarRetorno, verificarIpn, interpretar, reembolsar.
const env = require('../../../config/env');
const izipay = require('./izipay');
const simulador = require('./simulador');
const yape = require('./yape');

const PASARELAS = { izipay, simulador, yape };

function pasarelaActiva() {
  const pasarela = PASARELAS[env.pasarela];
  if (!pasarela) throw new Error(`PASARELA desconocida: ${env.pasarela}`);
  if (pasarela === simulador && !env.permiteSimulador) {
    throw new Error('El simulador de pagos solo puede usarse en desarrollo y pruebas');
  }
  return pasarela;
}

module.exports = { pasarelaActiva, PASARELAS };
