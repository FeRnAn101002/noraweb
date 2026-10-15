import { useEffect, useState } from 'react';
import { api, mensajeError, soles } from '../lib/api';
import { obtenerSocket } from '../lib/socket';

const ETIQUETA_ESTADO = {
  AGOTADO: { texto: 'Agotado', clase: 'bg-stone-200 text-stone-600' },
  SIN_REGISTRO: { texto: 'Disponible pronto', clase: 'bg-sky-100 text-sky-800' },
  ENCARGO: { texto: 'Por encargo · 1 día', clase: 'bg-violet-100 text-violet-800' },
};

function TarjetaProducto({ producto }) {
  const agotado = producto.estado === 'AGOTADO';
  const etiqueta = ETIQUETA_ESTADO[producto.estado];

  return (
    <article className={`flex flex-col overflow-hidden rounded-xl border border-stone-200 bg-white ${agotado ? 'opacity-60' : ''}`}>
      <div className="grid aspect-[4/3] place-items-center bg-choclo-100 text-4xl text-choclo-600" aria-hidden="true">
        {producto.imagenUrl ? (
          <img src={producto.imagenUrl} alt="" className="h-full w-full object-cover" />
        ) : (
          producto.nombre.charAt(0)
        )}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <h3 className="font-medium leading-snug">{producto.nombre}</h3>
        {producto.descripcion && <p className="text-sm text-stone-500">{producto.descripcion}</p>}
        <div className="mt-auto flex items-center justify-between gap-2 pt-2">
          <span className="text-lg font-semibold text-choclo-900">{soles(producto.precio)}</span>
          {etiqueta ? (
            <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${etiqueta.clase}`}>{etiqueta.texto}</span>
          ) : (
            <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-medium text-emerald-800">
              Quedan {producto.disponible}
            </span>
          )}
        </div>
        <button
          disabled={agotado}
          className="mt-2 rounded-lg bg-choclo-600 py-2 text-sm font-medium text-white hover:bg-choclo-700 disabled:cursor-not-allowed disabled:bg-stone-300"
          title="El carrito llega en el Sprint 2"
        >
          {agotado ? 'Agotado' : 'Agregar'}
        </button>
      </div>
    </article>
  );
}

export default function Catalogo() {
  const [catalogo, setCatalogo] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const cargar = () =>
      api
        .get('/catalogo')
        .then(({ data }) => {
          setCatalogo(data);
          setError('');
        })
        .catch((e) => setError(mensajeError(e)));

    cargar();
    // RF02: la disponibilidad se actualiza en tiempo real cuando hay ventas
    const socket = obtenerSocket();
    socket.on('stock:actualizado', cargar);
    return () => socket.off('stock:actualizado', cargar);
  }, []);

  return (
    <div className="space-y-8">
      <section className="rounded-2xl bg-choclo-600 px-6 py-10 text-white sm:px-10">
        <h1 className="text-3xl font-semibold sm:text-4xl">Pide y recoge sin hacer cola</h1>
        <p className="mt-2 max-w-xl text-choclo-50">
          Pastel de choclo y humitas de Pachía. Mira lo que queda hoy, paga en línea y recoge a la hora que elijas.
        </p>
      </section>

      {error && <p className="rounded-lg bg-red-50 p-4 text-red-800">{error}</p>}
      {!catalogo && !error && <p className="text-stone-500">Cargando catálogo…</p>}

      {catalogo?.categorias.map((categoria) => (
        <section key={categoria.id}>
          <h2 className="mb-3 text-xl font-semibold">{categoria.nombre}</h2>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
            {categoria.productos.map((p) => (
              <TarjetaProducto key={p.id} producto={p} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
