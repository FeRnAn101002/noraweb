// Adaptador de Izipay (formulario incrustado, motor Krypton V4).
// Basado en los ejemplos oficiales github.com/izipay-pe (Server-FormToken, Embedded-PaymentForm-React)
// y la documentación REST V4: el monto va en céntimos; kr-answer se firma con HMAC-SHA256:
//   - retorno del navegador → clave HMAC-SHA-256 (kr-hash-key = sha256_hmac)
//   - IPN servidor a servidor → contraseña de la API REST (kr-hash-key = password)
const { createHmac, timingSafeEqual } = require('node:crypto');
const env = require('../../../config/env');
const { ErrorHttp } = require('../../../lib/errores');

const cfg = env.izipay;

function configurada() {
  return Boolean(cfg.usuario && cfg.password && cfg.publicKey && cfg.hmacKey);
}

function autorizacion() {
  return `Basic ${Buffer.from(`${cfg.usuario}:${cfg.password}`).toString('base64')}`;
}

async function llamar(ruta, cuerpo) {
  const respuesta = await fetch(`${cfg.apiUrl}${ruta}`, {
    method: 'POST',
    headers: { Authorization: autorizacion(), 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo),
    signal: AbortSignal.timeout(15_000),
  });
  const datos = await respuesta.json().catch(() => ({}));
  if (datos.status !== 'SUCCESS') {
    console.error('Izipay respondió con error', ruta, datos?.answer?.errorCode, datos?.answer?.errorMessage);
    throw new ErrorHttp(502, 'La pasarela de pagos no respondió. Intenta de nuevo en unos segundos');
  }
  return datos.answer;
}

// Compara en tiempo constante el HMAC de kr-answer (tal como llegó) con kr-hash
function firmaValida(krAnswer, krHash, clave) {
  if (typeof krAnswer !== 'string' || typeof krHash !== 'string' || !clave) return false;
  const esperado = createHmac('sha256', clave).update(krAnswer, 'utf8').digest('hex');
  const a = Buffer.from(esperado, 'utf8');
  const b = Buffer.from(krHash, 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}

function leerRespuesta(krAnswer) {
  try {
    return JSON.parse(krAnswer);
  } catch {
    return null;
  }
}

module.exports = {
  nombre: 'izipay',
  configurada,

  async crearSesion({ pedido, cliente }) {
    if (!configurada()) throw new ErrorHttp(503, 'La pasarela Izipay no está configurada');
    const answer = await llamar('/api-payment/V4/Charge/CreatePayment', {
      amount: Math.round(Number(pedido.total) * 100),
      currency: 'PEN',
      orderId: pedido.codigo,
      customer: {
        email: cliente.email,
        reference: String(cliente.id),
        billingDetails: { firstName: cliente.nombres.slice(0, 63), cellPhoneNumber: cliente.celular ?? undefined },
      },
      ...(cfg.ipnUrl ? { ipnTargetUrl: cfg.ipnUrl } : {}),
    });
    return { proveedor: 'izipay', formToken: answer.formToken, publicKey: cfg.publicKey, staticUrl: cfg.staticUrl };
  },

  // Retorno del navegador (KR.onSubmit → rawClientAnswer + hash)
  verificarRetorno({ krAnswer, krHash }) {
    return firmaValida(krAnswer, krHash, cfg.hmacKey) ? leerRespuesta(krAnswer) : null;
  },

  // IPN: el body llega como x-www-form-urlencoded con kr-answer y kr-hash
  verificarIpn(body) {
    return firmaValida(body['kr-answer'], body['kr-hash'], cfg.password) ? leerRespuesta(body['kr-answer']) : null;
  },

  // Normaliza la respuesta de Izipay al formato interno
  interpretar(answer) {
    const transaccion = answer?.transactions?.[0] ?? {};
    return {
      codigoPedido: answer?.orderDetails?.orderId,
      aprobado: answer?.orderStatus === 'PAID',
      montoCentimos: Number(answer?.orderDetails?.orderTotalAmount ?? transaccion.amount ?? 0),
      transaccionId: transaccion.uuid ?? null,
      detalle: `${transaccion.paymentMethodType ?? ''} ${transaccion.detailedStatus ?? answer?.orderStatus ?? ''}`.trim(),
    };
  },

  // RN07: devolución de un pago aprobado (anula si aún no se liquidó, reembolsa si ya se liquidó)
  async reembolsar({ transaccionId, monto }) {
    await llamar('/api-payment/V4/Transaction/CancelOrRefund', {
      uuid: transaccionId,
      amount: Math.round(Number(monto) * 100),
      currency: 'PEN',
    });
  },

  _firmaValida: firmaValida,
};
