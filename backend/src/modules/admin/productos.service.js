const prisma = require('../../lib/prisma');
const { ErrorHttp } = require('../../lib/errores');
const { registrarAuditoria } = require('../../lib/auditoria');
const { borrarSubida } = require('../../lib/subidas');
const { emitir } = require('../../sockets');
const { hoyLima } = require('../../lib/fechas');

function aDto(p) {
  return {
    id: p.id,
    categoriaId: p.categoriaId,
    categoria: p.categoria?.nombre,
    nombre: p.nombre,
    descripcion: p.descripcion,
    precio: Number(p.precio),
    imagenUrl: p.imagenUrl,
    tipoStock: p.tipoStock,
    stockActual: p.stockActual,
    admiteCorte: p.admiteCorte,
    productoBaseId: p.productoBaseId,
    productoBase: p.productoBase?.nombre ?? null,
    porcionesPorUnidad: p.porcionesPorUnidad,
    anticipacionDias: p.anticipacionDias,
    orden: p.orden,
    activo: p.activo,
    updatedAt: p.updatedAt,
  };
}

const INCLUIR = { categoria: true, productoBase: true };

function avisarCatalogo() {
  emitir('publico', 'stock:actualizado', { fecha: hoyLima() });
}

async function listar() {
  const productos = await prisma.producto.findMany({
    include: INCLUIR,
    orderBy: [{ categoria: { orden: 'asc' } }, { orden: 'asc' }, { nombre: 'asc' }],
  });
  return productos.map(aDto);
}

async function validarRelaciones(datos, idActual) {
  if (datos.categoriaId !== undefined) {
    const categoria = await prisma.categoria.findUnique({ where: { id: datos.categoriaId } });
    if (!categoria) throw new ErrorHttp(400, 'La categoría no existe');
  }
  if (datos.productoBaseId) {
    if (datos.productoBaseId === idActual) throw new ErrorHttp(400, 'Un producto no puede ser su propio producto base');
    const base = await prisma.producto.findUnique({ where: { id: datos.productoBaseId } });
    if (!base || base.tipoStock !== 'DIARIO' || base.productoBaseId) {
      throw new ErrorHttp(400, 'El producto base debe ser un producto de stock diario (por ejemplo, la porción)');
    }
  }
  if (datos.tipoStock === 'CONTINUO' && datos.productoBaseId) {
    throw new ErrorHttp(400, 'Un producto de stock continuo no puede depender de otro producto');
  }
}

async function nombreLibre(nombre, idActual) {
  const repetido = await prisma.producto.findFirst({ where: { nombre, NOT: idActual ? { id: idActual } : undefined } });
  if (repetido) throw new ErrorHttp(409, 'Ya existe un producto con ese nombre');
}

async function crear(datos, usuario) {
  await validarRelaciones(datos);
  await nombreLibre(datos.nombre);

  const producto = await prisma.$transaction(async (tx) => {
    const p = await tx.producto.create({
      data: {
        ...datos,
        stockActual: datos.tipoStock === 'CONTINUO' ? (datos.stockActual ?? 0) : null,
        porcionesPorUnidad: datos.productoBaseId ? datos.porcionesPorUnidad : 1,
      },
      include: INCLUIR,
    });
    await registrarAuditoria({ usuarioId: usuario.id, entidad: 'producto', entidadId: p.id, accion: 'CREAR', datos }, tx);
    return p;
  });
  avisarCatalogo();
  return aDto(producto);
}

async function actualizar(id, datos, usuario) {
  const actual = await prisma.producto.findUnique({ where: { id } });
  if (!actual) throw new ErrorHttp(404, 'Producto no encontrado');

  const resultante = { ...actual, ...datos };
  await validarRelaciones(resultante, id);
  if (datos.nombre) await nombreLibre(datos.nombre, id);
  if (datos.tipoStock && datos.tipoStock !== actual.tipoStock) {
    const usado = await prisma.stockDiario.count({ where: { productoId: id } });
    if (usado > 0) throw new ErrorHttp(409, 'No se puede cambiar el tipo de stock de un producto que ya tiene registros de stock');
  }

  const cambios = Object.fromEntries(
    Object.entries(datos).filter(([k, v]) => String(actual[k] ?? '') !== String(v ?? '')),
  );
  if (Object.keys(cambios).length === 0) return aDto(await prisma.producto.findUnique({ where: { id }, include: INCLUIR }));

  const producto = await prisma.$transaction(async (tx) => {
    const p = await tx.producto.update({ where: { id }, data: cambios, include: INCLUIR });
    const antes = Object.fromEntries(Object.keys(cambios).map((k) => [k, actual[k]]));
    await registrarAuditoria(
      {
        usuarioId: usuario.id,
        entidad: 'producto',
        entidadId: id,
        accion: 'precio' in cambios ? 'CAMBIO_PRECIO' : 'EDITAR',
        datos: { antes, despues: cambios },
      },
      tx,
    );
    return p;
  });
  avisarCatalogo();
  return aDto(producto);
}

async function guardarImagen(id, archivo, usuario) {
  if (!archivo) throw new ErrorHttp(400, 'Adjunta una imagen');
  const actual = await prisma.producto.findUnique({ where: { id } });
  if (!actual) {
    borrarSubida(`/uploads/productos/${archivo.filename}`);
    throw new ErrorHttp(404, 'Producto no encontrado');
  }
  const imagenUrl = `/uploads/productos/${archivo.filename}`;
  const producto = await prisma.producto.update({ where: { id }, data: { imagenUrl }, include: INCLUIR });
  await registrarAuditoria({ usuarioId: usuario.id, entidad: 'producto', entidadId: id, accion: 'IMAGEN', datos: { imagenUrl } });
  borrarSubida(actual.imagenUrl);
  avisarCatalogo();
  return aDto(producto);
}

// ───── Categorías ─────

async function listarCategorias() {
  const categorias = await prisma.categoria.findMany({
    orderBy: { orden: 'asc' },
    include: { _count: { select: { productos: true } } },
  });
  return categorias.map((c) => ({ id: c.id, nombre: c.nombre, orden: c.orden, activo: c.activo, productos: c._count.productos }));
}

async function guardarCategoria(id, datos) {
  const repetida = await prisma.categoria.findFirst({ where: { nombre: datos.nombre, NOT: id ? { id } : undefined } });
  if (datos.nombre && repetida) throw new ErrorHttp(409, 'Ya existe una categoría con ese nombre');
  if (id) {
    const existe = await prisma.categoria.findUnique({ where: { id } });
    if (!existe) throw new ErrorHttp(404, 'Categoría no encontrada');
  }
  const categoria = id
    ? await prisma.categoria.update({ where: { id }, data: datos })
    : await prisma.categoria.create({ data: datos });
  avisarCatalogo();
  return categoria;
}

module.exports = { listar, crear, actualizar, guardarImagen, listarCategorias, guardarCategoria };
