// Libro de Reclamaciones virtual (D.S. 011-2011-PCM y modificatorias).
// Plazo de respuesta: 15 días hábiles improrrogables (art. 24.1 del Código, modificado por la Ley 31435).
const { randomBytes } = require('node:crypto');
const prisma = require('../../lib/prisma');
const { ErrorHttp } = require('../../lib/errores');
const { registrarAuditoria } = require('../../lib/auditoria');
const { hoyLima, aFechaDb, sumarDiasHabiles, diasHabilesHasta } = require('../../lib/fechas');
const { emitir } = require('../../sockets');
const { obtenerNegocio, obtenerFeriados } = require('../negocio/negocio');
const correos = require('./correos');

const DIAS_HABILES_RESPUESTA = 15;

const codigoReclamo = (id, fecha) => `R-${fecha.slice(0, 4)}-${String(id).padStart(6, '0')}`;

function aDto(r, feriados) {
  const fechaLimite = r.fechaLimite.toISOString().slice(0, 10);
  return {
    id: r.id,
    codigo: r.codigo,
    tipo: r.tipo,
    estado: r.estado,
    nombres: r.nombres,
    docTipo: r.docTipo,
    docNumero: r.docNumero,
    domicilio: r.domicilio,
    email: r.email,
    telefono: r.telefono,
    menorEdad: r.menorEdad,
    apoderado: r.apoderado,
    bienTipo: r.bienTipo,
    bienDescripcion: r.bienDescripcion,
    montoReclamado: r.montoReclamado == null ? null : Number(r.montoReclamado),
    numeroPedido: r.numeroPedido,
    detalle: r.detalle,
    pedidoCliente: r.pedidoCliente,
    respuestaPor: r.respuestaPor,
    fechaLimite,
    diasHabilesRestantes: r.estado === 'PENDIENTE' ? diasHabilesHasta(hoyLima(), fechaLimite, feriados) : null,
    respuesta: r.respuesta,
    respondidoAt: r.respondidoAt,
    respondidoPor: r.respondidoPor?.nombres ?? null,
    createdAt: r.createdAt,
  };
}

async function registrar(datos) {
  const feriados = await obtenerFeriados();
  const hoy = hoyLima();
  const fechaLimite = sumarDiasHabiles(hoy, DIAS_HABILES_RESPUESTA, feriados);

  const reclamo = await prisma.$transaction(async (tx) => {
    // Código provisional único; se reemplaza por el correlativo basado en el id
    const creado = await tx.reclamo.create({
      data: { ...datos, codigo: `T${Date.now().toString(36)}${randomBytes(3).toString('hex')}`, fechaLimite: aFechaDb(fechaLimite) },
    });
    return tx.reclamo.update({ where: { id: creado.id }, data: { codigo: codigoReclamo(creado.id, hoy) } });
  });

  const negocio = await obtenerNegocio();
  // La copia al consumidor debe llegar de inmediato; si el correo falla el reclamo igual queda registrado
  correos.enviarConstancia(reclamo, negocio).catch((e) => console.error('Constancia de reclamo no enviada', reclamo.codigo, e.message));
  if (negocio.emailReclamos) {
    correos.avisarNegocio(reclamo, negocio).catch((e) => console.error('Aviso de reclamo al negocio no enviado', e.message));
  }
  emitir('admin', 'reclamo:nuevo', { codigo: reclamo.codigo });

  return { codigo: reclamo.codigo, fecha: reclamo.createdAt, fechaLimite, email: reclamo.email };
}

async function listar({ estado } = {}) {
  const [reclamos, feriados] = await Promise.all([
    prisma.reclamo.findMany({
      where: estado ? { estado } : {},
      include: { respondidoPor: true },
      orderBy: [{ estado: 'asc' }, { fechaLimite: 'asc' }, { id: 'desc' }],
      take: 200,
    }),
    obtenerFeriados(),
  ]);
  return reclamos.map((r) => aDto(r, feriados));
}

async function responder(id, respuesta, usuario) {
  const actual = await prisma.reclamo.findUnique({ where: { id } });
  if (!actual) throw new ErrorHttp(404, 'Reclamo no encontrado');
  if (actual.estado === 'RESPONDIDO') throw new ErrorHttp(409, 'Este reclamo ya fue respondido');

  const reclamo = await prisma.$transaction(async (tx) => {
    const r = await tx.reclamo.update({
      where: { id },
      data: { respuesta, estado: 'RESPONDIDO', respondidoAt: new Date(), respondidoPorId: usuario.id },
      include: { respondidoPor: true },
    });
    await registrarAuditoria({ usuarioId: usuario.id, entidad: 'reclamo', entidadId: id, accion: 'RESPONDER' }, tx);
    return r;
  });

  let correoEnviado = false;
  if (reclamo.respuestaPor === 'CORREO') {
    try {
      await correos.enviarRespuesta(reclamo, await obtenerNegocio());
      correoEnviado = true;
    } catch (e) {
      console.error('Respuesta de reclamo no enviada', reclamo.codigo, e.message);
    }
  }
  return { ...aDto(reclamo, await obtenerFeriados()), correoEnviado };
}

module.exports = { DIAS_HABILES_RESPUESTA, registrar, listar, responder, codigoReclamo };
