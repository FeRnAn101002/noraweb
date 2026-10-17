import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { api, mensajeError, soles } from '../lib/api';
import { obtenerSocket } from '../lib/socket';
import { etiquetaDia, fechaLarga, hoyLima, sumarDias } from '../lib/fechas';
import { CORTES, useCarrito } from '../context/CarritoContext';
import { Aviso, Boton, Campo, claseInput } from '../components/ui';
import Dialogo from '../components/Dialogo';
import Galeria from '../components/Galeria';
import { FOTOS, GALERIA, fotoProducto } from '../lib/fotos';
import { REDES, useAtencion, useNegocio } from '../lib/negocio';
import { useInclinacion, useMagnetico, useParallax } from '../lib/puntero';
import { useRevelar } from '../lib/useRevelar';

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
      return { texto: `Quedan ${producto.disponible}`, clase: 'bg-panca text-ink' };
  }
}

// Lo que queda en la fuente para el día elegido: el dato vivo del negocio, en la portada
function MarcadorEnVivo({ catalogo, fecha, hoy }) {
  const productos = (catalogo?.categorias ?? [])
    .flatMap((c) => c.productos)
    .filter((p) => /pastel|humita/i.test(p.nombre) && !/fuente entera/i.test(p.nombre))
    .slice(0, 4);

  return (
    <div className="sobre-oscuro rounded-3xl bg-chacra p-5 text-white sm:p-6">
      <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-white/85">
        <span className="h-2.5 w-2.5 rounded-full bg-panca motion-safe:animate-latido" aria-hidden="true" />
        <span className="font-semibold text-white">
          {fecha === hoy ? 'Hoy en la fuente' : etiquetaDia(fecha) === 'Mañana' ? 'Separado para mañana' : `Separado para el ${etiquetaDia(fecha).toLowerCase()}`}
        </span>
        <span className="text-white/70">· se actualiza con cada venta</span>
      </p>
      <dl className="mt-4 grid grid-cols-2 gap-x-5 gap-y-4 sm:grid-cols-4">
        {productos.length === 0
          ? Array.from({ length: 4 }, (_, i) => <div key={i} className="h-14 animate-pulse rounded-xl bg-white/10" />)
          : productos.map((p) => (
              <div key={p.id} className="min-w-0">
                <dt className="truncate text-xs text-white/75">{nombreCorto(p.nombre)}</dt>
                <dd className="mt-1 font-display text-4xl leading-none font-bold tabular-nums">
                  {p.estado === 'DISPONIBLE' ? (
                    <span key={p.disponible} className="inline-block text-maiz motion-safe:animate-aparecer">
                      {p.disponible}
                    </span>
                  ) : (
                    <span className="text-2xl text-white/70">{p.estado === 'AGOTADO' ? 'Agotado' : 'Pronto'}</span>
                  )}
                </dd>
              </div>
            ))}
      </dl>
    </div>
  );
}

// "Pastel de choclo dulce" → "Pastel dulce"
const nombreCorto = (nombre) => nombre.replace(/^Pastel de choclo/i, 'Pastel');

// Sello giratorio con el año de fundación (decorativo: el dato también está en el texto)
function SelloDesde() {
  return (
    <div className="pointer-events-none absolute -top-4 -left-4 h-28 w-28 transition-transform duration-500 ease-[var(--ease-salida)] [transform:translate3d(calc(var(--px,0)*26px),calc(var(--py,0)*26px),0)] sm:-left-8 sm:h-36 sm:w-36" aria-hidden="true">
      <svg viewBox="0 0 120 120" className="h-full w-full motion-safe:animate-girar">
        <defs>
          <path id="circulo-sello" d="M60,60 m-44,0 a44,44 0 1,1 88,0 a44,44 0 1,1 -88,0" />
        </defs>
        <circle cx="60" cy="60" r="58" fill="#24401a" />
        <text fill="#f9c319" fontSize="11.5" fontWeight="700" letterSpacing="2.6" fontFamily="Barlow Condensed, sans-serif">
          <textPath href="#circulo-sello">DESDE 1993 · PACHÍA · TACNA ·</textPath>
        </text>
      </svg>
      <span className="absolute inset-0 grid place-items-center font-display text-3xl font-black text-white sm:text-4xl">1993</span>
    </div>
  );
}

// Choclo dibujado que flota junto a la foto
function ChocloFlotante({ className = '' }) {
  return (
    <svg viewBox="0 0 80 140" className={`pointer-events-none motion-safe:animate-flotar ${className}`} aria-hidden="true">
      <path d="M40 132 C14 118 6 86 18 70 C26 92 34 104 40 132Z" fill="#3b6728" />
      <path d="M40 132 C66 118 74 86 62 70 C54 92 46 104 40 132Z" fill="#86ca32" />
      <ellipse cx="40" cy="58" rx="20" ry="50" fill="#f9c319" />
      {Array.from({ length: 9 }, (_, fila) =>
        Array.from({ length: 4 }, (_, col) => (
          <ellipse key={`${fila}-${col}`} cx={28 + col * 8 + (fila % 2 ? 4 : 0)} cy={18 + fila * 9.5} rx="3.2" ry="3.8" fill="#e0a800" opacity={col === 3 && fila % 2 ? 0 : 0.9} />
        )),
      )}
    </svg>
  );
}

function Hero({ catalogo, fecha, hoy }) {
  const foto = FOTOS.portada;
  const parallax = useParallax();
  const iman = useMagnetico(0.35);
  // Cada línea del titular sube desde su propia máscara, una tras otra
  const linea = (texto, orden) => (
    <span className="block overflow-hidden pb-[0.06em]">
      <span className="block motion-safe:animate-subir-linea" style={{ animationDelay: `${200 + orden * 90}ms` }}>
        {texto}
      </span>
    </span>
  );

  return (
    <section {...parallax} className="relative overflow-hidden bg-maiz text-ink">
      {/* Granos de choclo de fondo, muy suaves */}
      <div className="pointer-events-none absolute -inset-4 opacity-[0.18] transition-transform duration-700 ease-[var(--ease-salida)] [transform:translate3d(calc(var(--px,0)*-8px),calc(var(--py,0)*-8px),0)] [background-image:radial-gradient(ellipse_at_center,#fff_0_38%,transparent_40%)] [background-size:26px_32px]" aria-hidden="true" />

      <div className="relative mx-auto grid max-w-7xl items-center gap-10 px-4 pt-10 pb-14 sm:px-6 md:grid-cols-[1.15fr_1fr] md:gap-12 md:pt-16 md:pb-20">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full bg-white/70 px-3.5 py-1.5 text-sm font-medium motion-safe:animate-aparecer">
            <span className="h-2 w-2 rounded-full bg-panca-oscuro" aria-hidden="true" />
            Desde 1993 en Pachía, Tacna
          </p>
          <h1 className="titular mt-5 text-[60px] leading-[0.9] sm:text-[84px] lg:text-[110px]">
            {linea('Pastel de choclo', 0)}
            {linea('de Pachía', 1)}
          </h1>
          <p className="mt-6 max-w-lg text-lg text-ink/85 motion-safe:animate-aparecer sm:text-xl sm:leading-8" style={{ animationDelay: '500ms' }}>
            Hecho cada madrugada con la receta de doña Nora. Pide hoy, paga en línea y recógelo a tu hora, sin hacer cola.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3 motion-safe:animate-aparecer" style={{ animationDelay: '600ms' }}>
            <a
              {...iman}
              href="#catalogo"
              className="inline-flex min-h-12 items-center gap-2 rounded-full bg-chacra px-7 text-sm font-semibold tracking-[0.06em] text-white uppercase transition-[background-color,transform,scale] duration-300 ease-[var(--ease-salida)] [transform:translate(var(--tx,0px),var(--ty,0px))] hover:bg-ink-soft active:scale-[0.98]"
            >
              Pedir ahora
            </a>
            <a
              href="#nuestra-historia"
              className="inline-flex min-h-12 items-center rounded-full border-2 border-ink px-6 text-sm font-semibold tracking-[0.06em] uppercase transition-colors duration-150 hover:bg-ink hover:text-maiz"
            >
              Nuestra historia
            </a>
          </div>
          <div className="mt-10 motion-safe:animate-aparecer" style={{ animationDelay: '750ms' }}>
            <MarcadorEnVivo catalogo={catalogo} fecha={fecha} hoy={hoy} />
          </div>
        </div>

        {/* Foto en óvalo, como el logo, con el sello y un choclo que flota */}
        <div className="relative mx-auto w-full max-w-[420px] transition-transform duration-500 ease-[var(--ease-salida)] [transform:translate3d(calc(var(--px,0)*-14px),calc(var(--py,0)*-14px),0)] md:max-w-[480px]">
          <div className="aspect-[4/5] overflow-hidden rounded-[50%] bg-maiz-soft shadow-[0_30px_60px_-25px_rgb(36_64_26/0.55)] ring-[10px] ring-crema motion-safe:animate-revelar-foto">
            <img
              src={foto.src}
              srcSet={foto.srcSet}
              sizes="(min-width: 768px) 480px, 90vw"
              width={foto.ancho}
              height={foto.alto}
              alt={foto.alt}
              fetchPriority="high"
              className="h-full w-full object-cover motion-safe:animate-asentar-foto"
            />
          </div>
          <SelloDesde />
          <span className="absolute -right-2 -bottom-6 transition-transform duration-500 ease-[var(--ease-salida)] [transform:translate3d(calc(var(--px,0)*34px),calc(var(--py,0)*34px),0)] sm:-right-6">
            <ChocloFlotante className="block h-32 w-20 sm:h-40 sm:w-24" />
          </span>
        </div>
      </div>
    </section>
  );
}

// Cinta que corre bajo la portada con lo que se vende en el local
const CINTA = ['Pastel de choclo dulce', 'Pastel salado con pollo', 'Humitas dulces y saladas', 'Recoge sin hacer cola', 'Desde 1993 en Pachía'];

function Cinta() {
  const grupo = (oculto) => (
    <ul className="flex shrink-0 items-center" aria-hidden={oculto || undefined}>
      {CINTA.map((t) => (
        <li key={t} className="flex items-center whitespace-nowrap">
          <span className="titular px-6 text-2xl text-maiz md:text-3xl">{t}</span>
          <span className="h-3 w-2.5 rounded-full bg-panca" aria-hidden="true" />
        </li>
      ))}
    </ul>
  );
  return (
    <div className="overflow-hidden bg-chacra py-4">
      <div className="flex w-max motion-safe:animate-cinta hover:[animation-play-state:paused]">
        {grupo(false)}
        {grupo(true)}
      </div>
    </div>
  );
}

// Desde 1993: la historia del negocio con sus propias fotos, que se revelan al entrar en vista
const HISTORIA = [
  { foto: 'mural', pie: 'Mural en homenaje a doña Nora Casilla Maldonado', clase: 'col-span-2 aspect-[4/3] md:col-span-3' },
  { foto: 'humitasMesa', pie: 'Humitas en panca, dulces y saladas', clase: 'aspect-[4/5] md:col-span-2 md:row-span-2 md:aspect-auto' },
  { foto: 'local', pie: 'Nuestro local en Pachía', clase: 'aspect-[4/5] md:col-span-3 md:aspect-[16/10]' },
];

function NuestraHistoria() {
  const [ref, visible] = useRevelar({ umbral: 0.15 });
  return (
    <section id="nuestra-historia" className="sobre-oscuro scroll-mt-24 bg-chacra text-white">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-20 sm:px-6 md:grid-cols-[minmax(0,24rem)_1fr] md:gap-14 md:py-28">
        <div className="md:sticky md:top-28 md:self-start">
          <h2 className="titular text-5xl text-maiz md:text-6xl">Desde 1993 en Pachía</h2>
          <p className="mt-5 text-lg text-white/85">
            Doña Nora Casilla Maldonado empezó a preparar pastel de choclo en Pachía en 1993. Su familia lo sigue haciendo cada madrugada, con su receta y con
            choclo del valle.
          </p>
          <p className="mt-4 text-white/75">Por eso cada día hay una cantidad fija: cuando se acaba la fuente, se acabó hasta mañana.</p>
          <a
            href="#catalogo"
            className="mt-8 inline-flex min-h-12 items-center rounded-full bg-maiz px-6 text-sm font-semibold tracking-[0.06em] text-ink uppercase transition-[background-color,transform] duration-150 hover:bg-white active:scale-[0.98]"
          >
            Ver lo que queda hoy
          </a>
        </div>

        <div ref={ref} data-revelar data-visible={visible} className="grid grid-cols-2 gap-3 md:grid-cols-5 md:gap-4">
          {HISTORIA.map((h, i) => {
            const foto = FOTOS[h.foto];
            return (
              <figure key={h.foto} className={`relative overflow-hidden rounded-3xl bg-ink-soft ${h.clase}`} style={{ '--orden': i }}>
                <img
                  data-foto
                  src={foto.src}
                  srcSet={foto.srcSet}
                  sizes="(min-width: 768px) 40vw, 50vw"
                  width={foto.ancho}
                  height={foto.alto}
                  alt={foto.alt}
                  loading="lazy"
                  className="absolute inset-0 h-full w-full object-cover"
                />
                <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-chacra/90 to-transparent px-4 pt-10 pb-3 text-xs text-white sm:text-sm">{h.pie}</figcaption>
              </figure>
            );
          })}
        </div>
      </div>
    </section>
  );
}

// Fuente de pastel dibujada, con cada corte señalado (porcentajes del ancho y alto del dibujo)
const POSICION_CORTE = {
  ESQUINA: { left: '15%', top: '18%' },
  CENTRO: { left: '50%', top: '50%' },
  BORDE: { left: '9%', top: '62%' },
  MAS_DORADO: { left: '84%', top: '78%', haciaIzquierda: true },
};

function MapaDeCortes() {
  const [ref, visible] = useRevelar({ umbral: 0.3 });
  return (
    <figure ref={ref} data-revelar data-visible={visible} className="relative">
      <svg data-foto viewBox="0 0 400 300" className="block h-auto w-full drop-shadow-[0_24px_30px_rgb(36_64_26/0.35)]" role="img" aria-label="Fuente rectangular de pastel de choclo vista desde arriba">
        <defs>
          <radialGradient id="costra" cx="50%" cy="45%" r="70%">
            <stop offset="0%" stopColor="#f7c64a" />
            <stop offset="60%" stopColor="#eaa52a" />
            <stop offset="100%" stopColor="#b8650c" />
          </radialGradient>
        </defs>
        <rect x="6" y="6" width="388" height="288" rx="34" fill="#fffaf0" />
        <rect x="6" y="6" width="388" height="288" rx="34" fill="none" stroke="#f3e6c4" strokeWidth="4" />
        <rect x="28" y="28" width="344" height="244" rx="20" fill="url(#costra)" />
        {/* Pasas y tostado de la superficie */}
        {[
          [80, 70], [140, 110], [210, 80], [290, 120], [330, 70], [110, 190], [180, 220], [250, 180], [320, 210], [60, 140], [270, 240], [200, 150],
        ].map(([x, y]) => (
          <ellipse key={`${x}-${y}`} cx={x} cy={y} rx="4.5" ry="3.2" fill="#5a2e0c" opacity="0.75" />
        ))}
        <rect x="28" y="28" width="344" height="244" rx="20" fill="none" stroke="#9a520a" strokeWidth="6" opacity="0.45" />
      </svg>
      <ul aria-label="Dónde está cada corte en la fuente">
        {CORTES.map((c, i) => (
          <li key={c.valor} data-marcador className="absolute w-0" style={{ left: POSICION_CORTE[c.valor].left, top: POSICION_CORTE[c.valor].top, '--orden': i }}>
            {/* El punto marca el lugar exacto; la etiqueta sale hacia el lado con más espacio */}
            <span className={`flex -translate-y-1/2 items-center gap-2 ${POSICION_CORTE[c.valor].haciaIzquierda ? 'translate-x-[calc(-100%+8px)] flex-row-reverse' : '-translate-x-2'}`}>
              <span className="h-4 w-4 shrink-0 rounded-full bg-white ring-4 ring-chacra" aria-hidden="true" />
              <span className="rounded-full bg-chacra px-3 py-1 text-xs font-semibold tracking-[0.04em] whitespace-nowrap text-white uppercase sm:text-sm">{c.texto}</span>
            </span>
          </li>
        ))}
      </ul>
    </figure>
  );
}

// Reconocimientos y notas de prensa verificadas (enlaces a las publicaciones originales)
const HITOS = [
  { titulo: 'Mistura', texto: 'Doña Nora representó a Tacna en la feria gastronómica Mistura, en Lima.' },
  { titulo: 'Perú, Mucho Gusto', texto: 'Participó en la feria de PromPerú realizada en Tacna.' },
  { titulo: 'Más de 30 años', texto: 'Preparando pastel de choclo en Pachía desde 1993.' },
];

const PRENSA = [
  { medio: 'El Comercio', titular: '¿A qué sabe Tacna?: 20 sabores de la heroica ciudad del Perú', anio: '2017', url: 'https://elcomercio.pe/gastronomia/ferias/tacna-20-sabores-heroica-ciudad-peru-418238-noticia/' },
  { medio: 'Perú21', titular: 'Tacna: Del picante a la tacneña al pastel de choclo', url: 'https://peru21.pe/cultura/tacna-picante-tacnena-pastel-choclo-75287-noticia/' },
  { medio: 'El Trinche', titular: 'El sabor de Tacna: una guía que va más allá del picante', url: 'https://www.eltrinche.com/el-sabor-de-tacna-una-guia-que-va-mas-alla-del-picante/' },
  { medio: 'Diario Correo', titular: 'Adiós Norita. Gracias Norita', anio: '2021', url: 'https://diariocorreo.pe/gastronomia/adios-norita-gracias-norita-tacna-pastel-de-choclo-humitas-noticia/' },
  { medio: 'Mistura 2014', titular: 'Pastel de choclo de la Sra. Nora Casilla (Tacna), video para Mistura', anio: '2014', url: 'https://www.youtube.com/watch?v=IEjmSUUH0xE' },
];

function FotoInclinable({ foto, className = '' }) {
  const inclinacion = useInclinacion(5);
  return (
    <figure
      {...inclinacion}
      className={`group relative overflow-hidden rounded-3xl transition-transform duration-300 ease-[var(--ease-salida)] [transform:perspective(900px)_rotateX(var(--rx,0deg))_rotateY(var(--ry,0deg))] ${className}`}
    >
      <img src={foto.src} srcSet={foto.srcSet} sizes="(min-width: 768px) 40vw, 100vw" width={foto.ancho} height={foto.alto} alt={foto.alt} loading="lazy" className="h-full w-full object-cover" />
      <span
        className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100 [background:radial-gradient(circle_at_var(--mx,50%)_var(--my,50%),rgb(255_255_255/0.25),transparent_45%)]"
        aria-hidden="true"
      />
      {foto.pie && <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-chacra/85 to-transparent px-4 pt-10 pb-3 text-sm text-white">{foto.pie}</figcaption>}
    </figure>
  );
}

function Reconocimientos() {
  const [ref, visible] = useRevelar({ umbral: 0.2 });
  return (
    <section id="reconocimientos" className="scroll-mt-24 bg-crema">
      <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 md:py-28">
        <div className="grid items-end gap-10 md:grid-cols-[1fr_1fr] md:gap-14">
          <div>
            <h2 className="titular text-5xl md:text-6xl">Reconocida en Tacna y en el Perú</h2>
            <p className="mt-5 max-w-lg text-lg text-charcoal">
              La receta de doña Nora llevó el pastel de choclo de Pachía a ferias nacionales y a las páginas de la prensa gastronómica.
            </p>
          </div>
          <ol ref={ref} data-revelar data-visible={visible} className="grid gap-3 sm:grid-cols-3">
            {HITOS.map((h, i) => (
              <li key={h.titulo} data-marcador style={{ '--orden': i }} className="rounded-3xl bg-maiz p-5">
                <p className="titular text-2xl leading-none">{h.titulo}</p>
                <p className="mt-3 text-sm text-ink/85">{h.texto}</p>
              </li>
            ))}
          </ol>
        </div>

        <div className="mt-14 grid gap-8 md:grid-cols-[0.9fr_1.1fr] md:gap-12">
          <FotoInclinable foto={{ ...GALERIA.find((g) => /feria/i.test(g.pie)), srcSet: undefined }} className="aspect-[4/3] md:aspect-auto" />

          <div>
            <h3 className="etiqueta text-charcoal">En la prensa</h3>
            <ul className="mt-4 divide-y divide-porcelain border-y border-porcelain">
              {PRENSA.map((p) => (
                <li key={p.url}>
                  <a
                    href={p.url}
                    target="_blank"
                    rel="noreferrer"
                    className="group relative flex items-center gap-4 overflow-hidden py-5 pr-2 pl-1 transition-colors duration-200 hover:text-ink"
                  >
                    {/* Franja amarilla que barre la fila al pasar el puntero */}
                    <span className="absolute inset-0 origin-left scale-x-0 rounded-2xl bg-maiz transition-transform duration-300 ease-[var(--ease-salida)] group-hover:scale-x-100 group-focus-visible:scale-x-100" aria-hidden="true" />
                    <span className="relative min-w-0 flex-1 px-3">
                      <span className="block font-display text-2xl leading-tight font-bold uppercase">{p.medio}</span>
                      <span className="mt-1 block text-sm text-charcoal group-hover:text-ink">
                        {p.titular}
                        {p.anio && ` · ${p.anio}`}
                      </span>
                    </span>
                    <span className="relative grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white ring-1 ring-porcelain transition-transform duration-300 group-hover:translate-x-1 group-hover:-rotate-45" aria-hidden="true">
                      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M5 12h14M13 6l6 6-6 6" />
                      </svg>
                    </span>
                    <span className="sr-only">(se abre en otra pestaña)</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}

function SeccionGaleria() {
  return (
    <section id="galeria" className="scroll-mt-24 bg-crema">
      <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 md:py-28">
        <div className="mb-10 flex flex-wrap items-end justify-between gap-6">
          <h2 className="titular text-5xl md:text-6xl">Galería</h2>
          <a
            href={REDES.facebook}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 items-center gap-2 rounded-full border-2 border-ink px-5 text-sm font-semibold tracking-[0.06em] uppercase transition-colors duration-150 hover:bg-ink hover:text-maiz"
          >
            Más fotos en Facebook
            <span className="sr-only">(se abre en otra pestaña)</span>
          </a>
        </div>
        <Galeria fotos={GALERIA} />
      </div>
    </section>
  );
}

function Visitanos({ negocio }) {
  const atencion = useAtencion(negocio?.horario);
  const horario = negocio?.horario ? `${negocio.horario.apertura} a ${negocio.horario.cierre}` : '10:00 a 18:00';
  const whatsapp = negocio?.telefono?.replace(/\D/g, '');
  return (
    <section id="visitanos" className="scroll-mt-24 bg-crema">
      <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-20 sm:px-6 md:grid-cols-[1.1fr_1fr] md:py-28">
        <FotoInclinable foto={{ ...FOTOS.local, pie: 'Pastel de Choclo y Humitas Nora, Pachía' }} className="aspect-[4/3]" />
        <div>
          <h2 className="titular text-5xl md:text-6xl">Visítanos en Pachía</h2>
          <p className={`mt-5 inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold ${atencion.abierto ? 'bg-panca text-ink' : 'bg-porcelain text-ink'}`}>
            <span className={`h-2.5 w-2.5 rounded-full ${atencion.abierto ? 'bg-ink motion-safe:animate-latido' : 'bg-charcoal'}`} aria-hidden="true" />
            {atencion.texto}
          </p>
          <dl className="mt-6 space-y-3 text-lg">
            <div>
              <dt className="text-sm text-charcoal">Dirección</dt>
              <dd>{negocio?.direccion ?? 'Pachía, Tacna'}</dd>
            </div>
            <div>
              <dt className="text-sm text-charcoal">Horario</dt>
              <dd>Todos los días de {horario}</dd>
            </div>
          </dl>
          <div className="mt-8 flex flex-wrap gap-3">
            <a
              href={REDES.mapa}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-12 items-center rounded-full bg-chacra px-6 text-sm font-semibold tracking-[0.06em] text-white uppercase transition-[background-color,transform] duration-150 hover:bg-ink-soft active:scale-[0.98]"
            >
              Cómo llegar
            </a>
            {whatsapp && (
              <a
                href={`https://wa.me/51${whatsapp.slice(-9)}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-12 items-center rounded-full bg-panca px-6 text-sm font-semibold tracking-[0.06em] text-ink uppercase transition-transform duration-150 active:scale-[0.98]"
              >
                Escríbenos por WhatsApp
              </a>
            )}
            <a
              href={REDES.instagram}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-12 items-center rounded-full border-2 border-ink px-6 text-sm font-semibold tracking-[0.06em] uppercase transition-colors duration-150 hover:bg-ink hover:text-maiz"
            >
              Instagram
            </a>
          </div>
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

const PASOS = [
  { titulo: 'Elige día y productos', texto: 'Mira lo que queda en tiempo real y arma tu pedido hasta con 7 días de anticipación.' },
  { titulo: 'Paga en línea', texto: 'Con tarjeta o Yape. Separamos tus productos mientras completas el pago.' },
  { titulo: 'Recoge sin hacer cola', texto: 'Muestra tu código de recojo en caja a la hora que elegiste. Te lo enviamos por correo.' },
];

export default function Catalogo() {
  const carrito = useCarrito();
  const negocio = useNegocio();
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
      <Hero catalogo={catalogo} fecha={fecha} hoy={hoy} />
      <Cinta />

      <div id="catalogo" className="mx-auto max-w-7xl scroll-mt-24 px-4 pt-16 pb-24 sm:px-6 md:pt-24">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <h2 className="titular text-5xl md:text-6xl">¿Para cuándo es tu pedido?</h2>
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
              className={`min-h-11 shrink-0 rounded-full px-5 py-2.5 text-sm font-medium whitespace-nowrap transition-colors duration-150 ${d === fecha ? 'bg-chacra text-white' : 'bg-white text-ink ring-1 ring-porcelain hover:bg-maiz-soft'}`}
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
            <div className="mb-6 flex items-center justify-between gap-4">
              <h2 className="text-3xl md:text-4xl">{categoria.nombre}</h2>
              <span className="rounded-full bg-maiz-soft px-3 py-1 text-xs font-semibold whitespace-nowrap text-maiz-deep">
                {categoria.productos.length} productos
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
              {categoria.productos.map((p) => (
                <TarjetaProducto key={p.id} producto={p} esHoy={fecha === hoy} enCarrito={carrito.enCarrito(p.id)} onAgregar={setAgregando} />
              ))}
            </div>
          </section>
        ))}
      </div>

      <NuestraHistoria />
      <Reconocimientos />

      <section id="como-funciona" className="scroll-mt-24 bg-maiz-soft">
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 md:py-28">
          <h2 className="titular max-w-2xl text-5xl md:text-6xl">Pide y recoge sin hacer cola</h2>
          <ol className="mt-12 grid gap-4 md:grid-cols-3 md:gap-6">
            {PASOS.map((p, i) => (
              <li key={p.titulo} className="rounded-3xl bg-white p-8 ring-1 ring-porcelain md:p-10">
                <span className="grid h-16 w-16 place-items-center rounded-full bg-maiz font-display text-3xl font-black text-ink" aria-hidden="true">
                  {i + 1}
                </span>
                <h3 className="mt-6 text-lg font-medium">{p.titulo}</h3>
                <p className="mt-2 text-charcoal">{p.texto}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <SeccionGaleria />

      <section className="overflow-hidden bg-panca text-ink">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 py-20 sm:px-6 md:grid-cols-[1fr_1.15fr] md:py-28">
          <div>
            <h2 className="titular text-5xl md:text-6xl">Tu corte, como en el mostrador</h2>
            <p className="mt-6 max-w-md text-lg text-ink/85">
              Elige la parte de la fuente que prefieres al agregar tu pastel. Sin costo adicional, según la disponibilidad de la fuente.
            </p>
          </div>
          <MapaDeCortes />
        </div>
      </section>

      <Visitanos negocio={negocio} />

      {carrito.unidades > 0 && (
        <div className="sobre-oscuro sticky bottom-0 z-20 bg-chacra pb-[env(safe-area-inset-bottom)] text-white">
          <Link to="/carrito" className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 text-sm font-medium tracking-[0.06em] uppercase sm:px-6">
            <span>
              Tu pedido · {carrito.unidades} {carrito.unidades === 1 ? 'producto' : 'productos'}
            </span>
            <span className="rounded-full bg-maiz px-4 py-1.5 text-ink">Ver pedido · {soles(carrito.total)}</span>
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
