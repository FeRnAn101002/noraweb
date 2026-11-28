const env = require('../../config/env');
const { enviarCorreo } = require('../../lib/mailer');

const soles = (n) => `S/ ${Number(n).toFixed(2)}`;
const CORTES = { BORDE: 'borde', CENTRO: 'centro', ESQUINA: 'esquina', MAS_DORADO: 'más dorado' };
const escapar = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function fechaHora(fecha) {
  return new Intl.DateTimeFormat('es-PE', { dateStyle: 'full', timeStyle: 'short', timeZone: 'America/Lima' }).format(fecha);
}

// RF06: confirmación con el código de recojo
function enviarConfirmacion(pedido, cliente) {
  const filas = pedido.items
    .map(
      (i) =>
        `<tr><td style="padding:4px 0">${i.cantidad} × ${escapar(i.producto.nombre)}${i.corte ? ` <em>(corte: ${CORTES[i.corte]})</em>` : ''}</td>` +
        `<td style="padding:4px 0;text-align:right">${soles(Number(i.precioUnitario) * i.cantidad)}</td></tr>`,
    )
    .join('');
  const enlace = `${env.urlPublica}/pedidos/${pedido.codigo}`;

  return enviarCorreo({
    para: cliente.email,
    asunto: `Pedido ${pedido.codigo} confirmado · Código de recojo ${pedido.codigoRecojo}`,
    texto:
      `Hola ${cliente.nombres}, tu pedido ${pedido.codigo} está pagado.\n` +
      `Código de recojo: ${pedido.codigoRecojo}\nRecojo: ${fechaHora(pedido.fechaRecojo)}\nTotal: ${soles(pedido.total)}\n` +
      `Detalle: ${enlace}\nPastel de Choclo Nora · Pachía, Tacna`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;color:#1c1917">
        <h2 style="color:#b45309">¡Gracias, ${escapar(cliente.nombres)}!</h2>
        <p>Tu pedido <strong>${pedido.codigo}</strong> está pagado. Preséntate en caja con este código:</p>
        <p style="font-size:32px;letter-spacing:6px;font-weight:bold;text-align:center;background:#fef3c7;padding:12px;border-radius:8px">${pedido.codigoRecojo}</p>
        <p><strong>Recojo:</strong> ${fechaHora(pedido.fechaRecojo)}<br>Pachía, Tacna</p>
        <table style="width:100%;border-top:1px solid #e7e5e4;margin-top:8px">${filas}
          <tr><td style="padding-top:8px;border-top:1px solid #e7e5e4"><strong>Total (incluye IGV)</strong></td>
          <td style="padding-top:8px;border-top:1px solid #e7e5e4;text-align:right"><strong>${soles(pedido.total)}</strong></td></tr>
        </table>
        <p><a href="${enlace}">Ver mi pedido</a> · Puedes cancelarlo con devolución hasta 2 horas antes del recojo.</p>
      </div>`,
  });
}

function enviarCancelacion(pedido, cliente, reembolsado) {
  return enviarCorreo({
    para: cliente.email,
    asunto: `Pedido ${pedido.codigo} cancelado`,
    texto:
      `Hola ${cliente.nombres}, cancelamos tu pedido ${pedido.codigo}. ` +
      (reembolsado ? `La devolución de ${soles(pedido.total)} se procesa con tu medio de pago.` : 'Te contactaremos para la devolución.'),
  });
}

// RN04: la solicitud para otro día fue aprobada y el cliente ya puede pagarla
function enviarAprobacion(pedido, cliente) {
  const plazo = new Intl.DateTimeFormat('es-PE', { timeStyle: 'short', dateStyle: 'medium', timeZone: 'America/Lima' }).format(pedido.reservaExpiraAt);
  return enviarCorreo({
    para: cliente.email,
    asunto: `Pedido ${pedido.codigo} aprobado · págalo con Yape`,
    texto:
      `Hola ${cliente.nombres}, aprobamos tu pedido ${pedido.codigo} para el ${fechaHora(pedido.fechaRecojo)}.
` +
      `Págalo con Yape (${soles(pedido.total)}) antes de: ${plazo}.
Pagar: ${env.urlPublica}/pagar/${pedido.codigo}`,
  });
}

function enviarRechazo(pedido, cliente, motivo) {
  return enviarCorreo({
    para: cliente.email,
    asunto: `Pedido ${pedido.codigo}: no pudimos aceptarlo`,
    texto: `Hola ${cliente.nombres}, no pudimos aceptar tu pedido ${pedido.codigo}: ${motivo}. No se te cobró nada; puedes pedir para otro día.`,
  });
}

module.exports = { enviarConfirmacion, enviarCancelacion, enviarAprobacion, enviarRechazo };
