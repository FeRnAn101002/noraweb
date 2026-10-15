const prisma = require('../../lib/prisma');
const { ErrorHttp } = require('../../lib/errores');
const { hoyLima, aFechaDb, sumarDias } = require('../../lib/fechas');
const { registrarAuditoria } = require('../../lib/auditoria');
const { emitir } = require('../../sockets');
const { disponibleDiario } = require('../catalogo/disponibilidad');

const DIAS_PREVENTA_POR_DEFECTO = 7; // RN04

// Productos cuyo stock se registra cada día (excluye derivados como las fuentes enteras)
function productosDiarios() {
  return prisma.producto.findMany({
    where: { activo: true, tipoStock: 'DIARIO', productoBaseId: null },
    include: { categoria: true },
    orderBy: [{ categoria: { orden: 'asc' } }, { orden: 'asc' }],
  });
}

function avisarCambioStock(fecha) {
  emitir('publico', 'stock:actualizado', { fecha });
}

async function diasPreventa() {
  const reglas = await prisma.configuracion.findUnique({ where: { clave: 'reglas.pedidos' } });
  return reglas?.valor?.diasAnticipacionMaxima ?? DIAS_PREVENTA_POR_DEFECTO;
}

// CU12: lo que cocina ve en "Stock del día"
async function stockDelDia(fecha = hoyLima()) {
  const [productos, filas, continuos] = await Promise.all([
    productosDiarios(),
    prisma.stockDiario.findMany({ where: { fecha: aFechaDb(fecha) } }),
    prisma.producto.findMany({
      where: { activo: true, tipoStock: 'CONTINUO' },
      include: { categoria: true },
      orderBy: [{ categoria: { orden: 'asc' } }, { orden: 'asc' }],
    }),
  ]);
  const porProducto = new Map(filas.map((f) => [f.productoId, f]));

  const diarios = productos.map((p) => {
    const s = porProducto.get(p.id);
    return {
      productoId: p.id,
      nombre: p.nombre,
      categoria: p.categoria.nombre,
      registrado: s?.produccion != null,
      produccion: s?.produccion ?? null,
      vendido: s?.vendido ?? 0,
      reservado: s?.reservado ?? 0,
      cupoPreventa: s?.cupoPreventa ?? 0,
      disponible: disponibleDiario(s),
      actualizadoAt: s?.updatedAt ?? null,
    };
  });

  return {
    fecha,
    esHoy: fecha === hoyLima(),
    registroCompleto: diarios.length > 0 && diarios.every((d) => d.registrado),
    diarios,
    continuos: continuos.map((p) => ({
      productoId: p.id,
      nombre: p.nombre,
      categoria: p.categoria.nombre,
      stockActual: p.stockActual ?? 0,
    })),
  };
}

// RN01: la producción se registra una vez al día; las correcciones las hace el administrador
async function registrarProduccion({ items, usuario }) {
  const fecha = hoyLima();
  const productos = await productosDiarios();
  const validos = new Map(productos.map((p) => [p.id, p]));

  await prisma.$transaction(async (tx) => {
    for (const { productoId, produccion } of items) {
      const producto = validos.get(productoId);
      if (!producto) throw new ErrorHttp(400, `El producto ${productoId} no lleva stock diario`);

      const actual = await tx.stockDiario.findUnique({
        where: { productoId_fecha: { productoId, fecha: aFechaDb(fecha) } },
      });
      if (actual?.produccion != null) {
        throw new ErrorHttp(409, `La producción de "${producto.nombre}" ya se registró hoy. Pide al administrador que la ajuste`);
      }
      const comprometido = (actual?.vendido ?? 0) + (actual?.reservado ?? 0);
      if (produccion < comprometido) {
        throw new ErrorHttp(400, `"${producto.nombre}" ya tiene ${comprometido} vendidas por preventa; la producción no puede ser menor`);
      }

      const fila = await tx.stockDiario.upsert({
        where: { productoId_fecha: { productoId, fecha: aFechaDb(fecha) } },
        update: { produccion },
        create: { productoId, fecha: aFechaDb(fecha), produccion },
      });
      await registrarAuditoria(
        { usuarioId: usuario.id, entidad: 'stock_diario', entidadId: fila.id, accion: 'REGISTRO_PRODUCCION', datos: { fecha, produccion } },
        tx,
      );
    }
  });

  avisarCambioStock(fecha);
  return stockDelDia(fecha);
}

// CU12 flujo 3a: corrección durante el día con motivo
async function ajustarProduccion({ productoId, produccion, motivo, usuario }) {
  const fecha = hoyLima();
  await prisma.$transaction(async (tx) => {
    const fila = await tx.stockDiario.findUnique({
      where: { productoId_fecha: { productoId, fecha: aFechaDb(fecha) } },
      include: { producto: true },
    });
    if (fila?.produccion == null) throw new ErrorHttp(404, 'Aún no se registra la producción de ese producto hoy');

    const comprometido = fila.vendido + fila.reservado;
    if (produccion < comprometido) {
      throw new ErrorHttp(400, `Ya hay ${comprometido} vendidas o reservadas de "${fila.producto.nombre}"; no puedes dejar menos`);
    }

    await tx.stockDiario.update({ where: { id: fila.id }, data: { produccion } });
    await registrarAuditoria(
      {
        usuarioId: usuario.id,
        entidad: 'stock_diario',
        entidadId: fila.id,
        accion: 'AJUSTE_PRODUCCION',
        motivo,
        datos: { fecha, antes: fila.produccion, despues: produccion },
      },
      tx,
    );
  });

  avisarCambioStock(fecha);
  return stockDelDia(fecha);
}

// Reposición o conteo de bebidas
async function ajustarStockContinuo({ productoId, stockActual, motivo, usuario }) {
  await prisma.$transaction(async (tx) => {
    const producto = await tx.producto.findUnique({ where: { id: productoId } });
    if (!producto || producto.tipoStock !== 'CONTINUO') throw new ErrorHttp(404, 'Producto de stock continuo no encontrado');

    await tx.producto.update({ where: { id: productoId }, data: { stockActual } });
    await registrarAuditoria(
      {
        usuarioId: usuario.id,
        entidad: 'producto',
        entidadId: productoId,
        accion: 'AJUSTE_STOCK',
        motivo,
        datos: { antes: producto.stockActual, despues: stockActual },
      },
      tx,
    );
  });

  avisarCambioStock(hoyLima());
  return stockDelDia();
}

// Cupos de preventa web por día (hoy + N días según RN04)
async function preventa() {
  const hoy = hoyLima();
  const dias = await diasPreventa();
  const fechas = Array.from({ length: dias + 1 }, (_, i) => sumarDias(hoy, i));

  const [productos, filas] = await Promise.all([
    productosDiarios(),
    prisma.stockDiario.findMany({
      where: { fecha: { gte: aFechaDb(fechas[0]), lte: aFechaDb(fechas.at(-1)) } },
    }),
  ]);
  const clave = (productoId, fecha) => `${productoId}|${fecha}`;
  const indice = new Map(filas.map((f) => [clave(f.productoId, f.fecha.toISOString().slice(0, 10)), f]));

  return {
    fechas,
    productos: productos.map((p) => ({
      productoId: p.id,
      nombre: p.nombre,
      dias: fechas.map((fecha) => {
        const f = indice.get(clave(p.id, fecha));
        return {
          fecha,
          cupoPreventa: f?.cupoPreventa ?? 0,
          produccion: f?.produccion ?? null, // con producción registrada el cupo ya no aplica
          vendido: f?.vendido ?? 0,
          reservado: f?.reservado ?? 0,
        };
      }),
    })),
  };
}

async function guardarCupos({ fecha, items, usuario }) {
  const hoy = hoyLima();
  const limite = sumarDias(hoy, await diasPreventa());
  if (fecha < hoy || fecha > limite) {
    throw new ErrorHttp(400, `Solo puedes definir cupos entre ${hoy} y ${limite}`);
  }
  const validos = new Set((await productosDiarios()).map((p) => p.id));

  await prisma.$transaction(async (tx) => {
    for (const { productoId, cupoPreventa } of items) {
      if (!validos.has(productoId)) throw new ErrorHttp(400, `El producto ${productoId} no lleva stock diario`);
      const actual = await tx.stockDiario.findUnique({
        where: { productoId_fecha: { productoId, fecha: aFechaDb(fecha) } },
      });
      const comprometido = (actual?.vendido ?? 0) + (actual?.reservado ?? 0);
      // Solo importa mientras no hay producción registrada (luego manda la producción real)
      if (actual?.produccion == null && cupoPreventa < comprometido) {
        throw new ErrorHttp(400, `Ya se vendieron ${comprometido} por web para ese día; el cupo no puede ser menor`);
      }
      const fila = await tx.stockDiario.upsert({
        where: { productoId_fecha: { productoId, fecha: aFechaDb(fecha) } },
        update: { cupoPreventa },
        create: { productoId, fecha: aFechaDb(fecha), cupoPreventa },
      });
      if ((actual?.cupoPreventa ?? 0) !== cupoPreventa) {
        await registrarAuditoria(
          {
            usuarioId: usuario.id,
            entidad: 'stock_diario',
            entidadId: fila.id,
            accion: 'CUPO_PREVENTA',
            datos: { fecha, antes: actual?.cupoPreventa ?? 0, despues: cupoPreventa },
          },
          tx,
        );
      }
    }
  });

  avisarCambioStock(fecha);
  return preventa();
}

module.exports = { stockDelDia, registrarProduccion, ajustarProduccion, ajustarStockContinuo, preventa, guardarCupos };
