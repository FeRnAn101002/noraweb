import { useState } from 'react';
import { Link } from 'react-router';
import { soles } from '../lib/api';
import { etiquetaDia, fechaLarga, hoyLima, sumarDias } from '../lib/fechas';
import { CORTES, claveItem, textoCorte, useCarrito } from '../context/CarritoContext';
import { Aviso, Boton, Campo, claseInput } from '../components/ui';
import Dialogo from '../components/Dialogo';
import { fotoProducto } from '../lib/fotos';
import { useInclinacion } from '../lib/puntero';
import { useCatalogo } from '../lib/useCatalogo';

const DIAS_VISIBLES = 8; // hoy + 7 (RN04)
const MAXIMO_A_PEDIDO = 50; // por producto en una solicitud (lo mismo que acepta la API)

// Cuántas unidades se pueden agregar: lo que queda o, si es "A pedido", hasta el máximo de una solicitud
const maximoDe = (producto) => (producto?.estado === 'A_PEDIDO' ? MAXIMO_A_PEDIDO : (producto?.disponible ?? 0));

function estadoProducto(producto, esHoy) {
  switch (producto.estado) {
    case 'AGOTADO':
      return { texto: 'Agotado', clase: 'bg-white text-charcoal ring-1 ring-stone-300' };
    case 'SIN_REGISTRO':
      return esHoy ? { texto: 'Disponible pronto', clase: 'bg-white text-charcoal ring-1 ring-stone-300' } : { texto: 'Sin cupo web', clase: 'bg-white text-charcoal ring-1 ring-stone-300' };
    case 'ENCARGO':
      return { texto: `Encargo · ${producto.anticipacionDias} día`, clase: 'bg-maiz-soft text-maiz-deep' };
    case 'A_PEDIDO':
      return { texto: 'A pedido', clase: 'bg-maiz text-ink' };
    default:
      return { texto: `Quedan ${producto.disponible}`, clase: 'bg-panca text-ink' };
  }
}

function ModalAgregar({ producto, maximo, onCerrar }) {
  const { agregar } = useCarrito();
  const [cantidad, setCantidad] = useState(1);
  const [corte, setCorte] = useState(null);
  const [nota, setNota] = useState('');

  return (
    <Dialogo sobretitulo="Agregar al pedido" titulo={producto.nombre} onCerrar={() => onCerrar(false)}>
        <p className="mt-1 text-charcoal">{soles(producto.precio)} c/u</p>

        <div className="mt-6 flex items-center gap-3" role="group" aria-label="Cantidad">
          <Boton tamano="lg" className="w-12 px-0" disabled={cantidad <= 1} onClick={() => setCantidad((c) => Math.max(1, c - 1))} aria-label="Quitar uno">
            −
          </Boton>
          <span className="titular w-12 text-center text-4xl tabular-nums" aria-live="polite" aria-atomic="true">
            {cantidad}
          </span>
          <Boton tamano="lg" className="w-12 px-0" disabled={cantidad >= maximo} onClick={() => setCantidad((c) => Math.min(maximo, c + 1))} aria-label="Agregar uno">
            +
          </Boton>
          <span className="text-sm text-charcoal">máx. {maximo}</span>
        </div>

        {producto.admiteCorte && (
          <fieldset className="mt-6">
            <legend className="etiqueta text-charcoal">¿Cómo te gusta el corte? · sin costo</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {[{ valor: null, texto: 'Me da igual' }, ...CORTES].map((c) => (
                <button
                  key={c.texto}
                  type="button"
                  onClick={() => setCorte(c.valor)}
                  aria-pressed={corte === c.valor}
                  className={`min-h-10 rounded-full px-4 py-2 text-sm transition-colors ${corte === c.valor ? 'bg-ink text-white' : 'bg-mist text-ink hover:bg-porcelain'}`}
                >
                  {c.texto}
                </button>
              ))}
            </div>
            <p className="mt-2 text-xs text-charcoal">Se atiende según la disponibilidad de la fuente.</p>
          </fieldset>
        )}

        <Campo etiqueta="Nota para la cocina (opcional)" className="mt-6">
          <input value={nota} onChange={(e) => setNota(e.target.value)} maxLength={160} className={claseInput} placeholder="Bien calientito, por favor" />
        </Campo>

        <div className="mt-8 flex gap-2">
          <Boton
            variante="primario"
            tamano="lg"
            className="flex-1"
            data-autofocus
            onClick={() => {
              agregar(producto, { cantidad, corte, nota });
              onCerrar(true, `${cantidad} ${producto.nombre} agregado al pedido`);
            }}
          >
            Agregar · {soles(producto.precio * cantidad)}
          </Boton>
          <Boton tamano="lg" variante="fantasma" onClick={() => onCerrar(false)}>
            Cancelar
          </Boton>
        </div>
    </Dialogo>
  );
}

function TarjetaProducto({ producto, esHoy, onAgregar, enCarrito }) {
  const vendible = ['DISPONIBLE', 'A_PEDIDO'].includes(producto.estado) && maximoDe(producto) - enCarrito > 0;
  const estado = estadoProducto(producto, esHoy);
  const palabra = producto.nombre.split(' ')[0];
  const foto = fotoProducto(producto);
  const [cargada, setCargada] = useState(false);
  const inclinacion = useInclinacion(4);

  return (
    <article
      {...inclinacion}
      className={`group flex flex-col overflow-hidden rounded-3xl bg-white ring-1 ring-porcelain [transform:perspective(1000px)_rotateX(var(--rx,0deg))_rotateY(var(--ry,0deg))] transition-[transform,translate,box-shadow] duration-300 ease-[var(--ease-salida)] [@media(hover:hover)]:hover:-translate-y-1 [@media(hover:hover)]:hover:shadow-[0_22px_40px_-24px_rgb(36_64_26/0.5)] ${producto.estado === 'DISPONIBLE' ? '' : 'text-charcoal'}`}
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-maiz-soft">
        {foto ? (
          <img
            src={foto}
            alt={producto.nombre}
            loading="lazy"
            onLoad={() => setCargada(true)}
            className={`h-full w-full object-cover transition-[opacity,transform] duration-500 ease-[var(--ease-salida)] [@media(hover:hover)]:group-hover:scale-[1.04] ${cargada ? 'opacity-100' : 'opacity-0'} ${producto.estado === 'AGOTADO' ? 'grayscale' : ''}`}
          />
        ) : (
          <div className="grid h-full place-items-center" aria-hidden="true">
            <span className="titular text-[40px] text-maiz-deep/25 sm:text-[56px] lg:text-[64px]">{palabra}</span>
          </div>
        )}
        <span
          className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100 [background:radial-gradient(circle_at_var(--mx,50%)_var(--my,50%),rgb(255_255_255/0.3),transparent_50%)]"
          aria-hidden="true"
        />
        <span className={`absolute top-2.5 left-2.5 rounded-full px-2.5 py-1 text-xs font-semibold tracking-[0.03em] uppercase shadow-sm sm:top-3 sm:left-3 sm:px-3 ${estado.clase}`}>{estado.texto}</span>
      </div>
      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <h3 className="text-[15px] leading-snug font-medium text-ink">{producto.nombre}</h3>
        {producto.descripcion && <p className="mt-1.5 line-clamp-2 text-sm text-charcoal">{producto.descripcion}</p>}
        <div className="mt-auto flex items-end justify-between gap-3 pt-5">
          <span className="font-display text-2xl leading-none font-bold text-ink sm:text-[28px]">{soles(producto.precio)}</span>
          {enCarrito > 0 && <span className="text-xs text-charcoal">{enCarrito} en tu pedido</span>}
        </div>
        <Boton variante="choclo" className="mt-4 w-full" disabled={!vendible} onClick={() => onAgregar(producto)}>
          {producto.estado === 'AGOTADO' ? 'Agotado' : enCarrito > 0 ? 'Agregar más' : 'Agregar'}
        </Boton>
      </div>
    </article>
  );
}

// Esqueleto de carga: reserva el espacio de la cuadrícula para que la página no salte al llegar los datos
function CatalogoCargando() {
  return (
    <div className="mt-16" aria-busy="true" aria-label="Cargando catálogo">
      <div className="mb-6 h-10 w-64 animate-pulse rounded-full bg-mist" />
      <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="overflow-hidden rounded-3xl bg-white ring-1 ring-porcelain">
            <div className="aspect-[4/3] animate-pulse bg-maiz-soft" />
            <div className="space-y-3 p-4 sm:p-5">
              <div className="h-4 w-3/4 animate-pulse rounded-full bg-mist" />
              <div className="h-3 w-1/2 animate-pulse rounded-full bg-mist" />
              <div className="h-11 animate-pulse rounded-full bg-mist" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// Recorrido del pedido web: esta página es el primer paso
const PASOS_PEDIDO = ['Elige día y productos', 'Revisa y paga', 'Recoge sin hacer cola'];

function PasosPedido() {
  return (
    <ol className="flex flex-wrap gap-2 text-sm" aria-label="Pasos del pedido">
      {PASOS_PEDIDO.map((paso, i) => (
        <li
          key={paso}
          aria-current={i === 0 ? 'step' : undefined}
          className={`inline-flex items-center gap-2 rounded-full py-1.5 pr-4 pl-1.5 ${i === 0 ? 'bg-chacra text-white' : 'bg-white/70 text-charcoal'}`}
        >
          <span className={`grid h-6 w-6 place-items-center rounded-full text-xs font-bold ${i === 0 ? 'bg-maiz text-ink' : 'bg-porcelain text-ink'}`} aria-hidden="true">
            {i + 1}
          </span>
          {paso}
        </li>
      ))}
    </ol>
  );
}

// Resumen siempre visible en escritorio: se edita sin salir del catálogo
function ResumenPedido({ carrito, disponibleDe, esHoy }) {
  const vacio = carrito.items.length === 0;
  return (
    <div className="rounded-3xl bg-white p-5 ring-1 ring-porcelain">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-2xl">Tu pedido</h2>
        <p className="text-sm text-charcoal">
          Recojo: <strong className="text-ink">{etiquetaDia(carrito.fecha)}</strong>
        </p>
      </div>

      {vacio ? (
        <p className="mt-6 rounded-2xl bg-mist p-4 text-sm text-charcoal">Aún no agregas productos. Elige uno de la lista para empezar.</p>
      ) : (
        <ul className="mt-4 divide-y divide-porcelain">
          {carrito.items.map((i) => {
            const clave = claveItem(i);
            const puedeSumar = disponibleDe(i.productoId) - carrito.enCarrito(i.productoId) > 0;
            return (
              <li key={clave} className="py-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{i.nombre}</p>
                    {(i.corte || i.nota) && <p className="truncate text-xs text-charcoal">{[textoCorte(i.corte), i.nota].filter(Boolean).join(' · ')}</p>}
                  </div>
                  <span className="text-sm font-semibold tabular-nums">{soles(i.precio * i.cantidad)}</span>
                </div>
                <div className="mt-2 flex items-center gap-2" role="group" aria-label={`Cantidad de ${i.nombre}`}>
                  <button
                    type="button"
                    onClick={() => carrito.cambiarCantidad(clave, i.cantidad - 1)}
                    className="grid h-9 w-9 place-items-center rounded-full ring-1 ring-porcelain hover:bg-mist"
                    aria-label={i.cantidad === 1 ? `Quitar ${i.nombre}` : `Quitar uno de ${i.nombre}`}
                  >
                    −
                  </button>
                  <span className="w-6 text-center text-sm tabular-nums">{i.cantidad}</span>
                  <button
                    type="button"
                    disabled={!puedeSumar}
                    onClick={() => carrito.cambiarCantidad(clave, i.cantidad + 1)}
                    className="grid h-9 w-9 place-items-center rounded-full ring-1 ring-porcelain hover:bg-mist disabled:cursor-not-allowed disabled:opacity-40"
                    aria-label={`Agregar uno de ${i.nombre}`}
                  >
                    +
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <div className="mt-4 flex items-baseline justify-between border-t border-porcelain pt-4">
        <span className="text-charcoal">Total</span>
        <span className="font-display text-3xl font-bold tabular-nums">{soles(carrito.total)}</span>
      </div>
      {vacio ? (
        <Boton variante="choclo" tamano="lg" className="mt-4 w-full" disabled>
          Revisar y pagar
        </Boton>
      ) : (
        <Link
          to="/carrito"
          className="mt-4 inline-flex min-h-12 w-full items-center justify-center rounded-full bg-maiz px-6 text-sm font-semibold tracking-[0.06em] text-ink uppercase transition-[background-color,transform] duration-150 hover:bg-[#ffd23f] active:scale-[0.98]"
        >
          Revisar y pagar
        </Link>
      )}
      <p className="mt-3 text-center text-xs text-charcoal">
        {esHoy
          ? 'Separamos tus productos por 10 minutos mientras pagas.'
          : 'Si para ese día no hay cupo, tu pedido queda como solicitud y lo pagas cuando lo aprobemos.'}
      </p>
    </div>
  );
}

export default function Pedir() {
  const carrito = useCarrito();
  const fecha = carrito.fecha;
  const hoy = hoyLima();
  const { catalogo, error } = useCatalogo(fecha);
  const [agregando, setAgregando] = useState(null);
  const [aviso, setAviso] = useState('');
  const [anuncio, setAnuncio] = useState('');

  const dias = Array.from({ length: DIAS_VISIBLES }, (_, i) => sumarDias(hoy, i));
  const productos = catalogo?.categorias.flatMap((c) => c.productos) ?? [];
  const disponibleDe = (id) => maximoDe(productos.find((p) => p.id === id));

  return (
    <div>
      <section className="border-b border-porcelain bg-maiz-soft">
        <div className="mx-auto max-w-7xl px-4 pt-8 pb-8 sm:px-6 md:pt-12">
          <PasosPedido />
          <h1 className="titular mt-6 text-5xl md:text-6xl">Arma tu pedido</h1>
          <p className="mt-3 max-w-2xl text-charcoal">Elige el día de recojo y agrega lo que quieras. La disponibilidad se actualiza en tiempo real.</p>

          <p className="mt-6 text-sm font-medium text-ink" id="dia-recojo">
            ¿Para cuándo? <span className="font-normal text-charcoal">· {fechaLarga(fecha)}</span>
          </p>
          <div className="-mx-1 mt-3 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]" role="group" aria-labelledby="dia-recojo">
            {dias.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => {
                  carrito.elegirFecha(d);
                  setAviso(carrito.items.length ? 'Cambiaste el día: revisa que lo de tu pedido siga disponible.' : '');
                }}
                aria-pressed={d === fecha}
                className={`min-h-11 shrink-0 rounded-full px-5 py-2.5 text-sm font-medium whitespace-nowrap transition-colors duration-150 ${d === fecha ? 'bg-chacra text-white' : 'bg-white text-ink ring-1 ring-porcelain hover:bg-maiz'}`}
              >
                {etiquetaDia(d)}
              </button>
            ))}
          </div>
        </div>
      </section>

      <div className="mx-auto grid max-w-7xl gap-8 px-4 pt-8 pb-24 sm:px-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-10">
        <div>
          {catalogo && catalogo.categorias.length > 1 && (
            <nav className="flex flex-wrap gap-2" aria-label="Categorías">
              {catalogo.categorias.map((c) => (
                <a key={c.id} href={`#categoria-${c.id}`} className="inline-flex min-h-10 items-center rounded-full bg-white px-4 text-sm ring-1 ring-porcelain transition-colors hover:bg-maiz-soft">
                  {c.nombre}
                </a>
              ))}
            </nav>
          )}

          {aviso && (
            <Aviso tipo="alerta" className="mt-6">
              {aviso}
            </Aviso>
          )}
          {error && (
            <Aviso tipo="error" className="mt-6">
              {error}
            </Aviso>
          )}
          {!catalogo && !error && <CatalogoCargando />}

          {catalogo?.categorias.map((categoria) => (
            <section key={categoria.id} id={`categoria-${categoria.id}`} className="mt-10 scroll-mt-28">
              <div className="mb-5 flex items-center justify-between gap-4">
                <h2 className="text-3xl">{categoria.nombre}</h2>
                <span className="rounded-full bg-maiz-soft px-3 py-1 text-xs font-semibold whitespace-nowrap text-maiz-deep">
                  {categoria.productos.length} productos
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:gap-5 xl:grid-cols-3">
                {categoria.productos.map((p) => (
                  <TarjetaProducto key={p.id} producto={p} esHoy={fecha === hoy} enCarrito={carrito.enCarrito(p.id)} onAgregar={setAgregando} />
                ))}
              </div>
            </section>
          ))}
        </div>

        <aside className="hidden lg:block" aria-label="Resumen del pedido">
          <div className="sticky top-28">
            <ResumenPedido carrito={carrito} disponibleDe={disponibleDe} esHoy={fecha === hoy} />
          </div>
        </aside>
      </div>

      {/* En celular y tablet, el resumen va en una barra fija abajo */}
      {carrito.unidades > 0 && (
        <div className="sobre-oscuro sticky bottom-0 z-20 bg-chacra pb-[env(safe-area-inset-bottom)] text-white lg:hidden">
          <Link to="/carrito" className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 text-sm font-medium tracking-[0.06em] uppercase sm:px-6">
            <span>
              Tu pedido · {carrito.unidades} {carrito.unidades === 1 ? 'producto' : 'productos'}
            </span>
            <span className="rounded-full bg-maiz px-4 py-1.5 text-ink">Revisar · {soles(carrito.total)}</span>
          </Link>
        </div>
      )}

      {agregando && (
        <ModalAgregar
          producto={agregando}
          maximo={Math.min(50, maximoDe(agregando) - carrito.enCarrito(agregando.id))}
          onCerrar={(_agregado, mensaje) => {
            setAgregando(null);
            if (mensaje) setAnuncio(mensaje);
          }}
        />
      )}

      {/* Anuncio para lectores de pantalla al agregar al pedido */}
      <p className="sr-only" role="status" aria-live="polite">
        {anuncio}
      </p>
    </div>
  );
}
