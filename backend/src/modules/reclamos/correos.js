const { enviarCorreo } = require('../../lib/mailer');

const escapar = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fecha = (d) => new Intl.DateTimeFormat('es-PE', { dateStyle: 'long', timeZone: 'America/Lima' }).format(new Date(d));
const fechaDia = (d) => new Intl.DateTimeFormat('es-PE', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(d));
const proveedor = (n) => `${n.razonSocial || n.nombre}${n.ruc ? ` (RUC ${n.ruc})` : ''}, ${n.direccion}`;

function filas(r) {
  const datos = [
    ['N.° de reclamación', r.codigo],
    ['Fecha', fecha(r.createdAt)],
    ['Tipo', r.tipo === 'RECLAMO' ? 'Reclamo' : 'Queja'],
    ['Consumidor', `${r.nombres} · ${r.docTipo} ${r.docNumero}`],
    ...(r.menorEdad ? [['Padre, madre o apoderado', r.apoderado]] : []),
    ['Domicilio', r.domicilio],
    ['Bien contratado', `${r.bienTipo === 'PRODUCTO' ? 'Producto' : 'Servicio'}: ${r.bienDescripcion}`],
    ...(r.montoReclamado != null ? [['Monto reclamado', `S/ ${Number(r.montoReclamado).toFixed(2)}`]] : []),
    ...(r.numeroPedido ? [['Pedido', r.numeroPedido]] : []),
    ['Detalle', r.detalle],
    ['Pedido del consumidor', r.pedidoCliente],
    ['Respuesta por', r.respuestaPor === 'CORREO' ? 'Correo electrónico' : 'Carta al domicilio'],
  ];
  return datos
    .map(([k, v]) => `<tr><td style="padding:4px 8px 4px 0;color:#57534e;vertical-align:top">${k}</td><td style="padding:4px 0">${escapar(v)}</td></tr>`)
    .join('');
}

// Copia inmediata de la Hoja de Reclamación al consumidor
function enviarConstancia(r, negocio) {
  return enviarCorreo({
    para: r.email,
    asunto: `Hoja de reclamación ${r.codigo} · ${negocio.nombre}`,
    texto:
      `Registramos tu ${r.tipo === 'RECLAMO' ? 'reclamo' : 'queja'} ${r.codigo}. Proveedor: ${proveedor(negocio)}. ` +
      `Te responderemos a más tardar el ${fechaDia(r.fechaLimite)} (15 días hábiles). ` +
      'La formulación del reclamo no impide acudir a otras vías de solución de controversias ni es requisito previo para interponer una denuncia ante el INDECOPI.',
    html: `
      <div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#1c1917">
        <h2 style="margin-bottom:4px">Hoja de reclamación ${r.codigo}</h2>
        <p style="margin-top:0;color:#57534e">${escapar(proveedor(negocio))}</p>
        <table style="width:100%;font-size:14px;border-collapse:collapse">${filas(r)}</table>
        <p><strong>Te responderemos a más tardar el ${fechaDia(r.fechaLimite)}</strong> (plazo de 15 días hábiles improrrogables).</p>
        <p style="font-size:12px;color:#57534e">La formulación del reclamo no impide acudir a otras vías de solución de controversias
        ni es requisito previo para interponer una denuncia ante el INDECOPI.</p>
      </div>`,
  });
}

function avisarNegocio(r, negocio) {
  return enviarCorreo({
    para: negocio.emailReclamos,
    asunto: `Nuevo ${r.tipo === 'RECLAMO' ? 'reclamo' : 'queja'} ${r.codigo} · responder antes del ${fechaDia(r.fechaLimite)}`,
    texto: `${r.nombres} registró ${r.codigo}. Detalle: ${r.detalle}\nRespóndelo desde Administración → Reclamos.`,
  });
}

function enviarRespuesta(r, negocio) {
  return enviarCorreo({
    para: r.email,
    asunto: `Respuesta a tu ${r.tipo === 'RECLAMO' ? 'reclamo' : 'queja'} ${r.codigo}`,
    texto: `Hola ${r.nombres},\n\n${r.respuesta}\n\n${negocio.razonSocial || negocio.nombre}`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#1c1917">
        <p>Hola ${escapar(r.nombres)},</p>
        <p>Respecto a tu ${r.tipo === 'RECLAMO' ? 'reclamo' : 'queja'} <strong>${r.codigo}</strong> del ${fecha(r.createdAt)}:</p>
        <blockquote style="border-left:3px solid #d97706;margin:0;padding:8px 12px;background:#fffbeb;white-space:pre-line">${escapar(r.respuesta)}</blockquote>
        <p>${escapar(proveedor(negocio))}</p>
      </div>`,
  });
}

module.exports = { enviarConstancia, avisarNegocio, enviarRespuesta };
