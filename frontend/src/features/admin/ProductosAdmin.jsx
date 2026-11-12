import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, mensajeError, soles } from '../../lib/api';
import { Aviso, Boton, Campo, Insignia, Tarjeta, claseInput, erroresPorCampo, useEnfocarError } from '../../components/ui';

const VACIO = {
  nombre: '',
  categoriaId: '',
  precio: '',
  descripcion: '',
  tipoStock: 'DIARIO',
  stockActual: 0,
  admiteCorte: false,
  esDerivado: false,
  productoBaseId: '',
  porcionesPorUnidad: 12,
  anticipacionDias: 0,
  orden: 0,
  activo: true,
};

function aFormulario(p) {
  return {
    ...VACIO,
    ...p,
    descripcion: p.descripcion ?? '',
    esDerivado: Boolean(p.productoBaseId),
    productoBaseId: p.productoBaseId ?? '',
    porcionesPorUnidad: p.productoBaseId ? p.porcionesPorUnidad : 12,
  };
}

function datosFoto(archivo) {
  const datos = new FormData();
  datos.append('imagen', archivo);
  return datos;
}

function FormularioProducto({ inicial, categorias, productos, onGuardado, onCancelar }) {
  const esNuevo = !inicial.id;
  const [form, setForm] = useState(inicial);
  const [errores, setErrores] = useState({});
  useEnfocarError(errores);
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [subiendo, setSubiendo] = useState(false);
  // Producto nuevo: la foto elegida se sube apenas se crea el producto
  const [fotoPendiente, setFotoPendiente] = useState(null);
  const vistaPrevia = useMemo(() => (fotoPendiente ? URL.createObjectURL(fotoPendiente) : ''), [fotoPendiente]);
  useEffect(() => () => vistaPrevia && URL.revokeObjectURL(vistaPrevia), [vistaPrevia]);

  const bases = productos.filter((p) => p.tipoStock === 'DIARIO' && !p.productoBaseId && p.id !== form.id);
  const poner = (campo, valor) => {
    setForm((f) => ({ ...f, [campo]: valor }));
    setErrores((e) => ({ ...e, [campo]: undefined }));
    setError('');
  };

  async function guardar(e) {
    e.preventDefault();
    const nuevos = {};
    if (form.nombre.trim().length < 3) nuevos.nombre = 'Mínimo 3 caracteres';
    if (!form.categoriaId) nuevos.categoriaId = 'Elige una categoría';
    if (!(Number(form.precio) > 0)) nuevos.precio = 'El precio debe ser mayor a 0';
    if (form.esDerivado && !form.productoBaseId) nuevos.productoBaseId = 'Elige el producto base';
    if (Object.keys(nuevos).length) return setErrores(nuevos);

    const datos = {
      nombre: form.nombre.trim(),
      categoriaId: Number(form.categoriaId),
      precio: Math.round(Number(form.precio) * 100) / 100,
      descripcion: form.descripcion.trim() || null,
      tipoStock: form.tipoStock,
      admiteCorte: form.admiteCorte,
      productoBaseId: form.tipoStock === 'DIARIO' && form.esDerivado ? Number(form.productoBaseId) : null,
      porcionesPorUnidad: form.tipoStock === 'DIARIO' && form.esDerivado ? Number(form.porcionesPorUnidad) : 1,
      anticipacionDias: Number(form.anticipacionDias),
      orden: Number(form.orden),
      activo: form.activo,
      ...(esNuevo && form.tipoStock === 'CONTINUO' ? { stockActual: Number(form.stockActual) } : {}),
    };

    setGuardando(true);
    try {
      let { data } = esNuevo ? await api.post('/admin/productos', datos) : await api.patch(`/admin/productos/${form.id}`, datos);
      if (esNuevo && fotoPendiente) {
        try {
          data = (await api.post(`/admin/productos/${data.id}/imagen`, datosFoto(fotoPendiente))).data;
        } catch (err) {
          // El producto ya existe: la foto se puede volver a subir desde "Editar"
          setError(`Producto creado, pero la foto no se subió: ${mensajeError(err)}`);
        }
      }
      onGuardado(data, esNuevo);
    } catch (err) {
      setErrores(erroresPorCampo(err));
      setError(mensajeError(err));
    } finally {
      setGuardando(false);
    }
  }

  async function subirImagen(e) {
    const archivo = e.target.files?.[0];
    e.target.value = '';
    if (!archivo) return;
    if (archivo.size > 2 * 1024 * 1024) return setError('La imagen no debe pesar más de 2 MB');
    if (esNuevo) return setFotoPendiente(archivo);
    setSubiendo(true);
    try {
      const { data } = await api.post(`/admin/productos/${form.id}/imagen`, datosFoto(archivo));
      setForm((f) => ({ ...f, imagenUrl: data.imagenUrl }));
      onGuardado(data, false, true);
    } catch (err) {
      setError(mensajeError(err));
    } finally {
      setSubiendo(false);
    }
  }

  return (
    <Tarjeta className="border-ink">
      <h2 className="text-xl">{esNuevo ? 'Nuevo producto' : `Editar: ${inicial.nombre}`}</h2>
      <form onSubmit={guardar} className="mt-4 grid gap-4 sm:grid-cols-2" noValidate>
        <Campo etiqueta="Nombre" error={errores.nombre} className="sm:col-span-2">
          <input value={form.nombre} onChange={(e) => poner('nombre', e.target.value)} className={claseInput} placeholder="Humita salada con queso de cabra" />
        </Campo>
        <Campo etiqueta="Categoría" error={errores.categoriaId}>
          <select value={form.categoriaId} onChange={(e) => poner('categoriaId', e.target.value)} className={claseInput}>
            <option value="">Elige una categoría</option>
            {categorias.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre}
              </option>
            ))}
          </select>
        </Campo>
        <Campo etiqueta="Precio con IGV (S/)" error={errores.precio}>
          <input type="number" step="0.10" min="0" value={form.precio} onChange={(e) => poner('precio', e.target.value)} className={claseInput} placeholder="7.00" />
        </Campo>
        <Campo etiqueta="Descripción" error={errores.descripcion} className="sm:col-span-2">
          <textarea rows={2} value={form.descripcion} onChange={(e) => poner('descripcion', e.target.value)} className={claseInput} maxLength={500} />
        </Campo>

        <fieldset className="sm:col-span-2">
          <legend className="text-sm text-stone-700">Tipo de stock</legend>
          <div className="mt-1 flex flex-wrap gap-4 text-sm">
            <label className="flex items-center gap-2">
              <input type="radio" checked={form.tipoStock === 'DIARIO'} onChange={() => poner('tipoStock', 'DIARIO')} />
              Producción diaria (pasteles, humitas)
            </label>
            <label className="flex items-center gap-2">
              <input type="radio" checked={form.tipoStock === 'CONTINUO'} onChange={() => poner('tipoStock', 'CONTINUO')} />
              Inventario continuo (bebidas)
            </label>
          </div>
          {!esNuevo && <p className="mt-1 text-xs text-stone-500">Solo se puede cambiar si el producto aún no tiene registros de stock.</p>}
        </fieldset>

        {form.tipoStock === 'CONTINUO' && esNuevo && (
          <Campo etiqueta="Unidades iniciales">
            <input type="number" min="0" value={form.stockActual} onChange={(e) => poner('stockActual', e.target.value)} className={claseInput} />
          </Campo>
        )}

        {form.tipoStock === 'DIARIO' && (
          <div className="space-y-3 sm:col-span-2">
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={form.admiteCorte} onChange={(e) => poner('admiteCorte', e.target.checked)} />
              El cliente puede elegir el corte (borde, centro, esquina, más dorado)
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={form.esDerivado} onChange={(e) => poner('esDerivado', e.target.checked)} />
              Se vende como varias porciones de otro producto (por ejemplo, fuente entera)
            </label>
            {form.esDerivado && (
              <div className="grid gap-4 sm:grid-cols-2">
                <Campo etiqueta="Descuenta del producto" error={errores.productoBaseId}>
                  <select value={form.productoBaseId} onChange={(e) => poner('productoBaseId', e.target.value)} className={claseInput}>
                    <option value="">Elige el producto base</option>
                    {bases.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nombre}
                      </option>
                    ))}
                  </select>
                </Campo>
                <Campo etiqueta="Porciones por unidad" error={errores.porcionesPorUnidad}>
                  <input type="number" min="1" max="100" value={form.porcionesPorUnidad} onChange={(e) => poner('porcionesPorUnidad', e.target.value)} className={claseInput} />
                </Campo>
              </div>
            )}
          </div>
        )}

        <Campo etiqueta="Días de anticipación para encargarlo" ayuda="0 = se vende el mismo día · fuentes enteras = 1 (RN03)" error={errores.anticipacionDias}>
          <input type="number" min="0" max="7" value={form.anticipacionDias} onChange={(e) => poner('anticipacionDias', e.target.value)} className={claseInput} />
        </Campo>
        <Campo etiqueta="Orden en el catálogo" error={errores.orden}>
          <input type="number" min="0" value={form.orden} onChange={(e) => poner('orden', e.target.value)} className={claseInput} />
        </Campo>
        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input type="checkbox" checked={form.activo} onChange={(e) => poner('activo', e.target.checked)} />
          Visible en el catálogo y en el salón
        </label>

        <div className="flex items-center gap-4 sm:col-span-2">
          <div className="grid h-20 w-24 shrink-0 place-items-center overflow-hidden rounded-sm bg-maiz-soft text-2xl text-ink">
            {form.imagenUrl || vistaPrevia ? (
              <img src={form.imagenUrl || vistaPrevia} alt={`Foto de ${form.nombre || 'el producto'}`} className="h-full w-full object-cover" />
            ) : (
              form.nombre.charAt(0)
            )}
          </div>
          <label className="cursor-pointer">
            <span className="inline-flex rounded-sm border border-stone-300 px-4 py-2 text-sm font-medium hover:bg-mist">
              {subiendo ? 'Subiendo…' : form.imagenUrl || vistaPrevia ? 'Cambiar foto' : 'Elegir foto'}
            </span>
            <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={subirImagen} disabled={subiendo || guardando} />
            <span className="mt-1 block text-xs text-stone-500">
              JPG, PNG o WebP, hasta 2 MB{esNuevo && ' · se sube al crear el producto'}
            </span>
          </label>
        </div>

        {error && (
          <Aviso tipo="error" className="sm:col-span-2">
            {error}
          </Aviso>
        )}
        <div className="flex gap-2 sm:col-span-2">
          <Boton variante="primario" disabled={guardando}>
            {guardando ? 'Guardando…' : esNuevo ? 'Crear producto' : 'Guardar cambios'}
          </Boton>
          <Boton type="button" variante="fantasma" onClick={onCancelar}>
            {esNuevo ? 'Cancelar' : 'Cerrar'}
          </Boton>
        </div>
      </form>
    </Tarjeta>
  );
}

function Categorias({ categorias, onCambio }) {
  const [nueva, setNueva] = useState('');
  const [error, setError] = useState('');

  async function guardar(id, datos) {
    setError('');
    try {
      if (id) await api.patch(`/admin/categorias/${id}`, datos);
      else await api.post('/admin/categorias', datos);
      onCambio();
      return true;
    } catch (err) {
      setError(mensajeError(err));
      return false;
    }
  }

  return (
    <Tarjeta>
      <h2 className="text-xl">Categorías</h2>
      <ul className="mt-2 divide-y divide-stone-100">
        {categorias.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center gap-3 py-2">
            <input
              defaultValue={c.nombre}
              onBlur={(e) => e.target.value.trim() !== c.nombre && guardar(c.id, { nombre: e.target.value.trim() })}
              className={`${claseInput} min-w-48 flex-1`}
              aria-label={`Nombre de la categoría ${c.nombre}`}
            />
            <input
              type="number"
              min="0"
              defaultValue={c.orden}
              onBlur={(e) => Number(e.target.value) !== c.orden && guardar(c.id, { orden: Number(e.target.value) })}
              className={`${claseInput} w-20!`}
              aria-label={`Orden de ${c.nombre}`}
            />
            <span className="w-24 text-xs text-stone-500">{c.productos} producto(s)</span>
            <Boton tamano="sm" variante={c.activo ? 'secundario' : 'primario'} onClick={() => guardar(c.id, { activo: !c.activo })}>
              {c.activo ? 'Ocultar' : 'Mostrar'}
            </Boton>
          </li>
        ))}
      </ul>
      <form
        className="mt-3 flex gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          if (nueva.trim().length < 3) return setError('El nombre de la categoría debe tener al menos 3 caracteres');
          if (await guardar(null, { nombre: nueva.trim(), orden: categorias.length + 1 })) setNueva('');
        }}
      >
        <input value={nueva} onChange={(e) => setNueva(e.target.value)} placeholder="Nueva categoría" className={`${claseInput} flex-1`} />
        <Boton>Agregar</Boton>
      </form>
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
    </Tarjeta>
  );
}

export default function ProductosAdmin() {
  const [productos, setProductos] = useState([]);
  const [categorias, setCategorias] = useState([]);
  const [editando, setEditando] = useState(null);
  const [filtro, setFiltro] = useState({ texto: '', categoriaId: '', inactivos: true });
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');

  const cargar = useCallback(async () => {
    try {
      const [p, c] = await Promise.all([api.get('/admin/productos'), api.get('/admin/categorias')]);
      setProductos(p.data);
      setCategorias(c.data);
    } catch (err) {
      setError(mensajeError(err));
    }
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const visibles = useMemo(() => {
    const texto = filtro.texto.trim().toLowerCase();
    return productos.filter(
      (p) =>
        (!texto || p.nombre.toLowerCase().includes(texto)) &&
        (!filtro.categoriaId || p.categoriaId === Number(filtro.categoriaId)) &&
        (filtro.inactivos || p.activo),
    );
  }, [productos, filtro]);

  function alGuardar(producto, esNuevo, soloImagen) {
    cargar();
    if (esNuevo) {
      setEditando(aFormulario(producto));
      setAviso(producto.imagenUrl ? 'Producto creado con su foto.' : 'Producto creado. Ahora puedes subir su foto.');
    } else if (!soloImagen) {
      setEditando(null);
      setAviso('Cambios guardados');
    }
  }

  async function alternarActivo(p) {
    try {
      await api.patch(`/admin/productos/${p.id}`, { activo: !p.activo });
      setAviso(p.activo ? `"${p.nombre}" ya no aparece en el catálogo` : `"${p.nombre}" vuelve a estar a la venta`);
      cargar();
    } catch (err) {
      setError(mensajeError(err));
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-4xl">Productos y precios</h1>
        {!editando && (
          <Boton variante="primario" onClick={() => { setEditando({ ...VACIO }); setAviso(''); }}>
            Nuevo producto
          </Boton>
        )}
      </div>

      {error && <Aviso tipo="error">{error}</Aviso>}
      {aviso && <Aviso tipo="exito">{aviso}</Aviso>}

      {editando && (
        <FormularioProducto
          key={editando.id ?? 'nuevo'}
          inicial={editando}
          categorias={categorias}
          productos={productos}
          onGuardado={alGuardar}
          onCancelar={() => setEditando(null)}
        />
      )}

      <Tarjeta className="p-0 sm:p-0">
        <div className="flex flex-wrap gap-3 border-b border-stone-200 p-4">
          <input
            value={filtro.texto}
            onChange={(e) => setFiltro({ ...filtro, texto: e.target.value })}
            placeholder="Buscar producto"
            className={`${claseInput} min-w-48 flex-1`}
            aria-label="Buscar producto"
          />
          <select value={filtro.categoriaId} onChange={(e) => setFiltro({ ...filtro, categoriaId: e.target.value })} className={`${claseInput} w-auto!`} aria-label="Filtrar por categoría">
            <option value="">Todas las categorías</option>
            {categorias.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre}
              </option>
            ))}
          </select>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={filtro.inactivos} onChange={(e) => setFiltro({ ...filtro, inactivos: e.target.checked })} />
            Mostrar ocultos
          </label>
        </div>
        <ul className="divide-y divide-stone-100">
          {visibles.map((p) => (
            <li key={p.id} className={`flex flex-wrap items-center gap-3 px-4 py-3 ${p.activo ? '' : 'bg-mist text-stone-500'}`}>
              <div className="grid h-12 w-14 shrink-0 place-items-center overflow-hidden rounded-sm bg-maiz-soft text-ink">
                {p.imagenUrl ? <img src={p.imagenUrl} alt="" className="h-full w-full object-cover" /> : p.nombre.charAt(0)}
              </div>
              <div className="min-w-48 flex-1">
                <p className="font-medium">{p.nombre}</p>
                <div className="mt-0.5 flex flex-wrap gap-1.5">
                  <Insignia>{p.categoria}</Insignia>
                  {p.tipoStock === 'CONTINUO' && <Insignia color="azul">Continuo · {p.stockActual} u.</Insignia>}
                  {p.productoBase && <Insignia color="violeta">{p.porcionesPorUnidad} porciones de {p.productoBase}</Insignia>}
                  {p.anticipacionDias > 0 && <Insignia color="ambar">Encargo {p.anticipacionDias} día(s)</Insignia>}
                  {!p.activo && <Insignia color="rojo">Oculto</Insignia>}
                </div>
              </div>
              <span className="w-20 text-right font-semibold">{soles(p.precio)}</span>
              <div className="flex gap-2">
                <Boton tamano="sm" onClick={() => { setEditando(aFormulario(p)); setAviso(''); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>
                  Editar
                </Boton>
                <Boton tamano="sm" variante={p.activo ? 'peligro' : 'primario'} onClick={() => alternarActivo(p)}>
                  {p.activo ? 'Ocultar' : 'Activar'}
                </Boton>
              </div>
            </li>
          ))}
          {visibles.length === 0 && <li className="px-4 py-8 text-center text-stone-500">No hay productos con ese filtro.</li>}
        </ul>
      </Tarjeta>

      <Categorias categorias={categorias} onCambio={cargar} />
    </div>
  );
}
