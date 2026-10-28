// Datos de la cuenta Yape del negocio (configuracion.yape). Los edita el administrador.
const { obtenerConfig } = require('../../lib/configuracion');

const YAPE_POR_DEFECTO = { numero: '', titular: '', qrUrl: '' };

const obtenerYape = () => obtenerConfig('yape', YAPE_POR_DEFECTO);

module.exports = { YAPE_POR_DEFECTO, obtenerYape };
