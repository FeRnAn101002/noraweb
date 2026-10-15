const { randomInt } = require('node:crypto');

// Sin 0/O, 1/I/L para que el cliente pueda dictar el código sin confusiones
const ALFABETO = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

function codigoAleatorio(largo) {
  let s = '';
  for (let i = 0; i < largo; i++) s += ALFABETO[randomInt(ALFABETO.length)];
  return s;
}

const codigoPedido = () => `NW-${codigoAleatorio(6)}`;
const codigoRecojo = () => codigoAleatorio(6);

module.exports = { codigoPedido, codigoRecojo };
