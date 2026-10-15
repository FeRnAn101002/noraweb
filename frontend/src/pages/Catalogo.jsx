import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { api, mensajeError, soles } from '../lib/api';
import { obtenerSocket } from '../lib/socket';
import { etiquetaDia, hoyLima, sumarDias } from '../lib/fechas';
import { CORTES, useCarrito } from '../context/CarritoContext';
import { Aviso, Boton, Campo, claseInput } from '../components/ui';

const DIAS_VISIBLES = 8; // hoy + 7 (RN04)

function etiquetaEstado(producto, esHoy) {
  switch (producto.estado) {
    case 'AGOTADO':
      return { texto: 'Agotado', clase: 'bg-stone-200 text-stone-600' };
    case 'SIN_REGISTRO':
      return esHoy ? { texto: 'Disponible pronto', clase: 'bg-sky-100 text-sky-800' } : { texto: 'Sin cupo web', clase: 'bg-stone-200 text-stone-600' };
    case 'ENCARGO':
      return { texto: `Encargo con ${producto.anticipacionDias} día`, clase: 'bg-violet-100 text-violet-800' };
    default:
      return { texto: `Quedan ${producto.disponible}`, clase: 'bg-emerald-100 text-emerald-800' };
  }
}

function ModalAgregar({ producto, maximo, onCerrar }) {
  const { agregar } = useCarrito();
  const [cantidad, setCantidad] = useState(1);
  const [corte, setCorte] = useState(null);
  const [nota, setNota] = useState('');

  return (
    <div className="fixed inset-0 z-30 flex items-end justify-center bg-black/40 sm:items-center" role="dialog" aria-modal="true" aria-labelledby="titulo-agregar" onClick={onCerrar}>
      <div className="w-full max-w-md rounded-t-2xl bg-white p-5 sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <h2 id="titulo-agregar" className="text-lg font-semibold">
          {producto.nombre}
        </h2>
        <p className="text-choclo-900">{soles(producto.precio)} c/u</p>

        <div className="mt-4 flex items-center gap-3">
          <Boton tamano="lg" className="w-12 px-0" onClick={() => setCantidad((c) => Math.max(1, c - 1))} aria-label="Quitar uno">
            −
          </Boton>
          <span className="w-10 text-center text-2xl font-semibold" aria-live="polite">
            {cantidad}
          </span>
          <Boton tamano="lg" className="w-12 px-0" disabled={cantidad >= maximo} onClick={() => setCantidad((c) => Math.min(maximo, c + 1))} aria-label="Agregar uno">
            +
          </Boton>
          <span className="text-sm text-stone-500">máx. {maximo}</span>
        </div>

        {producto.admiteCorte && (
          <fieldset className="mt-4">
            <legend className="text-sm text-stone-700">¿Cómo te gusta el corte? (sin costo)</legend>
            <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-5">
              {[{ valor: null, texto: 'Me da igual' }, ...CORTES].map((c) => (
                <button
                  key={c.texto}
                  type="button"
                  onClick={() => setCorte(c.valor)}
                  aria-pressed={corte === c.valor}
                  className={`rounded-lg border px-2 py-2 text-sm ${corte === c.valor ? 'border-choclo-600 bg-choclo-50 font-medium text-choclo-900' : 'border-stone-300'}`}
                >
                  {c.texto}
                </button>
              ))}
            </div>
            <p className="mt-1 text-xs text-stone-500">Se atiende según la disponibilidad de la fuente.</p>
          </fieldset>
        )}

        <Campo etiqueta="Nota para la cocina (opcional)" className="mt-4">
          <input value={nota} onChange={(e) => setNota(e.target.value)} maxLength={160} className={claseInput} placeholder="Bien calientito, por favor" />
        </Campo>

        <div className="mt-5 flex gap-2">
          <Boton
            variante="primario"
            tamano="lg"
            className="flex-1"
            onClick={() => {
              agregar(producto, { cantidad, corte, nota });
              onCerrar(true);
            }}
          >
            Agregar · {soles(producto.precio * cantidad)}
          </Boton>
          <Boton tamano="lg" variante="fantasma" onClick={() => onCerrar(false)}>
            Cancelar
          </Boton>
        </div>
      </div>
    </div>
  );
}

function TarjetaProducto({ producto, esHoy, onAgregar, enCarrito }) {
  const vendible = producto.estado === 'DISPONIBLE' && producto.disponible - enCarrito > 0;
  const etiqueta = etiquetaEstado(producto, esHoy);

  return (
    <article className={`flex flex-col overflow-hidden rounded-xl border border-stone-200 bg-white ${producto.estado === 'DISPONIBLE' ? '' : 'opacity-60'}`}>
      <div className="grid aspect-[4/3] place-items-center bg-choclo-100 text-4xl text-choclo-600" aria-hidden="true">
        {producto.imagenUrl ? <img src={producto.imagenUrl} alt="" className="h-full w-full object-cover" /> : producto.nombre.charAt(0)}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <h3 className="leading-snug font-medium">{producto.nombre}</h3>
        {producto.descripcion && <p className="text-sm text-stone-500">{producto.descripcion}</p>}
        <div className="mt-auto flex items-center justify-between gap-2 pt-2">
          <span className="text-lg font-semibold text-choclo-900">{soles(producto.precio)}</span>
          <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${etiqueta.clase}`}>{etiqueta.texto}</span>
        </div>
        <Boton variante="primario" className="mt-2" disabled={!vendible} onClick={() => onAgregar(producto)}>
          {producto.estado === 'AGOTADO' ? 'Agotado' : enCarrito > 0 ? `Agregar más (${enCarrito} en carrito)` : 'Agregar'}
        </Boton>
      </div>
    </article>
  );
}

export default function Catalogo() {
  const carrito = useCarrito();
  const [catalogo, setCatalogo] = useState(null);
  const [error, setError] = useState('');
  const [agregando, setAgregando] = useState(null);
  const [aviso, setAviso] = useState('');
  const fecha = carrito.fecha;
  const hoy = hoyLima();

  useEffect(() => {
    let vigente = true;
    const cargar = () =>
      api
        .get('/catalogo', { params: { fecha } })
        .then(({ data }) => {
          if (!vigente) return;
          setCatalogo(data);
          setError('');
        })
        .catch((e) => vigente && setError(mensajeError(e)));

    cargar();
    // RF02: la disponibilidad se actualiza en tiempo real cuando hay ventas
    const socket = obtenerSocket();
    socket.on('stock:actualizado', cargar);
    return () => {
      vigente = false;
      socket.off('stock:actualizado', cargar);
    };
  }, [fecha]);

  const dias = Array.from({ length: DIAS_VISIBLES }, (_, i) => sumarDias(hoy, i));

  return (
    <div className="space-y-6">
      <section className="rounded-2xl bg-choclo-600 px-6 py-8 text-white sm:px-10">
        <h1 className="text-3xl font-semibold sm:text-4xl">Pide y recoge sin hacer cola</h1>
        <p className="mt-2 max-w-xl text-choclo-50">Pastel de choclo y humitas de Pachía. Elige el día, paga en línea y recoge a la hora que quieras.</p>
      </section>

      <section aria-labelledby="titulo-dia">
        <h2 id="titulo-dia" className="mb-2 text-sm font-medium text-stone-700">
          ¿Para qué día es tu pedido?
        </h2>
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          {dias.map((d) => (
            <button
              key={d}
              onClick={() => {
                carrito.elegirFecha(d);
                setAviso(carrito.items.length ? 'Cambiaste el día: revisa que lo de tu carrito siga disponible.' : '');
              }}
              aria-pressed={d === fecha}
              className={`shrink-0 rounded-full border px-4 py-2 text-sm whitespace-nowrap ${d === fecha ? 'border-choclo-600 bg-choclo-600 font-medium text-white' : 'border-stone-300 bg-white hover:bg-stone-100'}`}
            >
              {etiquetaDia(d)}
            </button>
          ))}
        </div>
      </section>

      {aviso && <Aviso tipo="alerta">{aviso}</Aviso>}
      {error && <Aviso tipo="error">{error}</Aviso>}
      {!catalogo && !error && <p className="text-stone-500">Cargando catálogo…</p>}

      {catalogo?.categorias.map((categoria) => (
        <section key={categoria.id}>
          <h2 className="mb-3 text-xl font-semibold">{categoria.nombre}</h2>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
            {categoria.productos.map((p) => (
              <TarjetaProducto key={p.id} producto={p} esHoy={fecha === hoy} enCarrito={carrito.enCarrito(p.id)} onAgregar={setAgregando} />
            ))}
          </div>
        </section>
      ))}

      {carrito.unidades > 0 && (
        <div className="sticky bottom-4 z-20 flex justify-center">
          <Link to="/carrito" className="flex items-center gap-3 rounded-full bg-stone-900 px-6 py-3 font-medium text-white shadow-lg hover:bg-stone-800">
            Ver carrito ({carrito.unidades}) · {soles(carrito.total)}
          </Link>
        </div>
      )}

      {agregando && (
        <ModalAgregar
          producto={agregando}
          maximo={Math.min(50, agregando.disponible - carrito.enCarrito(agregando.id))}
          onCerrar={() => setAgregando(null)}
        />
      )}
    </div>
  );
}
