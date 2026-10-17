import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { api, mensajeError, soles } from '../lib/api';
import { obtenerSocket } from '../lib/socket';
import { etiquetaDia, fechaLarga, hoyLima, sumarDias } from '../lib/fechas';
import { CORTES, useCarrito } from '../context/CarritoContext';
import { Aviso, Boton, Campo, claseInput } from '../components/ui';
import Dialogo from '../components/Dialogo';

const DIAS_VISIBLES = 8; // hoy + 7 (RN04)

function estadoProducto(producto, esHoy) {
  switch (producto.estado) {
    case 'AGOTADO':
      return { texto: 'Agotado', clase: 'bg-white text-charcoal ring-1 ring-stone-300' };
    case 'SIN_REGISTRO':
      return esHoy ? { texto: 'Disponible pronto', clase: 'bg-white text-charcoal ring-1 ring-stone-300' } : { texto: 'Sin cupo web', clase: 'bg-white text-charcoal ring-1 ring-stone-300' };
    case 'ENCARGO':
      return { texto: `Encargo · ${producto.anticipacionDias} día`, clase: 'bg-maiz-soft text-maiz-deep' };
    default:
      return { texto: `Quedan ${producto.disponible}`, clase: 'bg-ink text-white' };
  }
}

// Patrón de granos de maíz (decorativo) para el panel principal mientras no haya fotografía de campaña
function PatronMaiz() {
  const filas = 18;
  const columnas = 14;
  return (
    <svg viewBox={`0 0 ${columnas * 18} ${filas * 22}`} className="h-full w-full" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
      {Array.from({ length: filas * columnas }, (_, i) => {
        const fila = Math.floor(i / columnas);
        const col = i % columnas;
        const desplazamiento = fila % 2 ? 9 : 0;
        // Brillo irregular pero estable, para que parezca la textura de una mazorca
        const opacidad = 0.08 + (((fila * 7 + col * 13) % 11) / 11) * 0.42;
        return <rect key={i} x={col * 18 + desplazamiento + 2} y={fila * 22 + 2} width="14" height="18" rx="7" fill="#d99a0b" opacity={opacidad} />;
      })}
    </svg>
  );
}

function Hero() {
  return (
    <section className="sobre-oscuro relative overflow-hidden bg-ink text-white">
      <div className="pointer-events-none absolute inset-y-0 right-0 hidden w-[46%] md:block">
        <PatronMaiz />
        <div className="absolute inset-0 bg-ink/35" />
      </div>
      <div className="relative mx-auto flex min-h-[460px] max-w-7xl flex-col justify-end px-4 pt-20 pb-14 sm:px-6 md:min-h-[560px] md:pb-20">
        <p className="etiqueta text-maiz">Pachía · Tacna</p>
        <h1 className="titular mt-4 max-w-3xl text-[64px] leading-[0.95] sm:text-[88px] lg:text-[112px]">
          Pastel de choclo
          <br />
          de Pachía
        </h1>
        <p className="mt-6 max-w-xl text-lg font-medium text-white/85 sm:text-2xl sm:leading-9">
          Hecho cada madrugada. Pide hoy, paga en línea y recógelo a tu hora, sin hacer cola.
        </p>
        <div className="mt-9 flex flex-wrap items-center gap-6">
          <a href="#catalogo" className="rounded-sm border border-white bg-white px-7 py-3.5 text-sm font-medium tracking-[0.06em] text-ink uppercase hover:bg-mist">
            Pedir ahora
          </a>
          <a href="#como-funciona" className="group inline-flex min-h-11 items-center gap-2 text-sm font-medium tracking-[0.06em] uppercase">
            Cómo funciona
            <span className="transition-transform group-hover:translate-x-1" aria-hidden="true">
              →
            </span>
          </a>
        </div>
      </div>
    </section>
  );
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
  const vendible = producto.estado === 'DISPONIBLE' && producto.disponible - enCarrito > 0;
  const estado = estadoProducto(producto, esHoy);
  const palabra = producto.nombre.split(' ')[0];

  return (
    <article className={`flex flex-col bg-mist ${producto.estado === 'DISPONIBLE' ? '' : 'text-charcoal'}`}>
      <div className="relative aspect-[4/3] overflow-hidden">
        {producto.imagenUrl ? (
          <img src={producto.imagenUrl} alt={producto.nombre} className="h-full w-full object-cover" loading="lazy" />
        ) : (
          <div className="grid h-full place-items-center" aria-hidden="true">
            <span className="titular text-[40px] text-ink/[0.07] sm:text-[56px] lg:text-[64px]">{palabra}</span>
          </div>
        )}
        <span className={`absolute top-2.5 left-2.5 rounded-full px-2.5 py-1 text-xs font-medium tracking-[0.03em] uppercase sm:top-3 sm:left-3 sm:px-3 ${estado.clase}`}>{estado.texto}</span>
      </div>
      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <h3 className="text-[15px] leading-snug font-medium text-ink">{producto.nombre}</h3>
        {producto.descripcion && <p className="mt-1.5 line-clamp-2 text-sm text-charcoal">{producto.descripcion}</p>}
        <div className="mt-auto flex items-end justify-between gap-3 pt-5">
          <span className="font-display text-2xl leading-none font-bold text-ink sm:text-[28px]">{soles(producto.precio)}</span>
          {enCarrito > 0 && <span className="text-xs text-charcoal">{enCarrito} en tu pedido</span>}
        </div>
        <Boton className="mt-4 w-full" disabled={!vendible} onClick={() => onAgregar(producto)}>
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
      <div className="mb-6 h-10 w-64 animate-pulse bg-mist" />
      <div className="grid grid-cols-2 gap-px lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="bg-mist">
            <div className="aspect-[4/3] animate-pulse bg-porcelain/60" />
            <div className="space-y-3 p-4 sm:p-5">
              <div className="h-4 w-3/4 animate-pulse bg-porcelain" />
              <div className="h-3 w-1/2 animate-pulse bg-porcelain" />
              <div className="h-11 animate-pulse bg-porcelain" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

const PASOS = [
  { titulo: 'Elige día y productos', texto: 'Mira lo que queda en tiempo real y arma tu pedido hasta con 7 días de anticipación.' },
  { titulo: 'Paga en línea', texto: 'Con tarjeta o Yape. Separamos tus productos mientras completas el pago.' },
  { titulo: 'Recoge sin hacer cola', texto: 'Muestra tu código de recojo en caja a la hora que elegiste. Te lo enviamos por correo.' },
];

export default function Catalogo() {
  const carrito = useCarrito();
  const [catalogo, setCatalogo] = useState(null);
  const [error, setError] = useState('');
  const [agregando, setAgregando] = useState(null);
  const [aviso, setAviso] = useState('');
  const [anuncio, setAnuncio] = useState('');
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
    <div>
      <Hero />

      <div id="catalogo" className="mx-auto max-w-7xl scroll-mt-24 px-4 pt-16 pb-24 sm:px-6 md:pt-24">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="etiqueta text-charcoal">Catálogo del día</p>
            <h2 className="titular mt-3 text-5xl md:text-6xl">¿Para cuándo es tu pedido?</h2>
            <p className="mt-3 text-charcoal">{fechaLarga(fecha)} · la disponibilidad se actualiza en tiempo real</p>
          </div>
        </div>
        <div className="-mx-1 mt-8 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]" role="group" aria-label="Día de recojo">
          {dias.map((d) => (
            <button
              key={d}
              onClick={() => {
                carrito.elegirFecha(d);
                setAviso(carrito.items.length ? 'Cambiaste el día: revisa que lo de tu carrito siga disponible.' : '');
              }}
              aria-pressed={d === fecha}
              className={`min-h-11 shrink-0 rounded-full px-5 py-2.5 text-sm whitespace-nowrap transition-colors ${d === fecha ? 'bg-ink text-white' : 'bg-mist text-ink hover:bg-porcelain'}`}
            >
              {etiquetaDia(d)}
            </button>
          ))}
        </div>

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
          <section key={categoria.id} className="mt-16">
            <div className="mb-6 flex items-baseline justify-between gap-4 border-b border-ink pb-3">
              <h2 className="text-3xl md:text-4xl">{categoria.nombre}</h2>
              <span className="etiqueta whitespace-nowrap text-charcoal">{categoria.productos.length} productos</span>
            </div>
            <div className="grid grid-cols-2 gap-px bg-white lg:grid-cols-4">
              {categoria.productos.map((p) => (
                <TarjetaProducto key={p.id} producto={p} esHoy={fecha === hoy} enCarrito={carrito.enCarrito(p.id)} onAgregar={setAgregando} />
              ))}
            </div>
          </section>
        ))}
      </div>

      <section id="como-funciona" className="scroll-mt-24 bg-porcelain">
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 md:py-28">
          <p className="etiqueta text-charcoal">Cómo funciona</p>
          <h2 className="titular mt-3 max-w-2xl text-5xl md:text-6xl">Pide y recoge sin hacer cola</h2>
          <ol className="mt-12 grid gap-px bg-porcelain md:grid-cols-3">
            {PASOS.map((p, i) => (
              <li key={p.titulo} className="bg-white p-8 md:p-10">
                <span className="titular text-6xl text-maiz-oscuro" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
                <h3 className="mt-6 text-lg font-medium">{p.titulo}</h3>
                <p className="mt-2 text-charcoal">{p.texto}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="sobre-oscuro bg-ink text-white">
        <div className="mx-auto grid max-w-7xl gap-12 px-4 py-20 sm:px-6 md:grid-cols-2 md:py-28">
          <div>
            <p className="etiqueta text-maiz">Atención de siempre</p>
            <h2 className="titular mt-3 text-5xl md:text-6xl">Tu corte, como en el mostrador</h2>
            <p className="mt-6 max-w-md text-lg text-white/80">
              Elige la parte de la fuente que prefieres al agregar tu pastel. Sin costo adicional, según la disponibilidad de la fuente.
            </p>
          </div>
          <ul className="grid grid-cols-2 gap-px self-end bg-white/15">
            {CORTES.map((c) => (
              <li key={c.valor} className="bg-ink p-6">
                <span className="titular text-4xl">{c.texto}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {carrito.unidades > 0 && (
        <div className="sobre-oscuro sticky bottom-0 z-20 border-t border-ink bg-ink pb-[env(safe-area-inset-bottom)] text-white">
          <Link to="/carrito" className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 text-sm font-medium tracking-[0.06em] uppercase sm:px-6">
            <span>
              Tu pedido · {carrito.unidades} {carrito.unidades === 1 ? 'producto' : 'productos'}
            </span>
            <span>{soles(carrito.total)} →</span>
          </Link>
        </div>
      )}

      {agregando && (
        <ModalAgregar
          producto={agregando}
          maximo={Math.min(50, agregando.disponible - carrito.enCarrito(agregando.id))}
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
