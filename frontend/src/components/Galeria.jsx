import { useEffect, useRef, useState } from 'react';
import { useInclinacion } from '../lib/puntero';

const ENFOCABLES = 'button:not([disabled]), a[href]';

/**
 * Visor de fotos a pantalla completa: flechas del teclado o deslizar para cambiar, Escape para cerrar.
 * El foco queda dentro del visor y vuelve a la miniatura que lo abrió.
 */
function Visor({ fotos, indice, onCambiar, onCerrar }) {
  const caja = useRef(null);
  const inicioToque = useRef(null);
  const foto = fotos[indice];
  const anterior = () => onCambiar((indice - 1 + fotos.length) % fotos.length);
  const siguiente = () => onCambiar((indice + 1) % fotos.length);

  useEffect(() => {
    const previo = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    caja.current.querySelector('[data-autofocus]')?.focus();
    return () => {
      document.body.style.overflow = overflow;
      previo?.focus?.();
    };
  }, []);

  useEffect(() => {
    function alTeclear(e) {
      if (e.key === 'Escape') return onCerrar();
      if (e.key === 'ArrowLeft') return anterior();
      if (e.key === 'ArrowRight') return siguiente();
      if (e.key !== 'Tab') return;
      const elementos = [...caja.current.querySelectorAll(ENFOCABLES)];
      const primero = elementos[0];
      const ultimo = elementos.at(-1);
      if (e.shiftKey && document.activeElement === primero) {
        e.preventDefault();
        ultimo.focus();
      } else if (!e.shiftKey && document.activeElement === ultimo) {
        e.preventDefault();
        primero.focus();
      }
    }
    document.addEventListener('keydown', alTeclear);
    return () => document.removeEventListener('keydown', alTeclear);
  });

  const claseBoton =
    'grid h-12 w-12 shrink-0 place-items-center rounded-full bg-white/10 text-white transition-colors duration-150 hover:bg-maiz hover:text-ink active:scale-95';

  return (
    <div
      ref={caja}
      role="dialog"
      aria-modal="true"
      aria-label="Galería de fotos"
      className="sobre-oscuro fixed inset-0 z-50 flex flex-col bg-chacra/95 text-white backdrop-blur-sm motion-safe:animate-aparecer"
      onPointerDown={(e) => (inicioToque.current = e.clientX)}
      onPointerUp={(e) => {
        if (inicioToque.current == null) return;
        const dx = e.clientX - inicioToque.current;
        inicioToque.current = null;
        if (Math.abs(dx) > 50) (dx > 0 ? anterior : siguiente)();
      }}
    >
      <div className="flex items-center justify-between gap-4 px-4 pt-[max(1rem,env(safe-area-inset-top))] sm:px-6">
        <p className="text-sm text-white/80 tabular-nums" aria-live="polite">
          {indice + 1} de {fotos.length}
        </p>
        <button type="button" data-autofocus onClick={onCerrar} className={claseBoton} aria-label="Cerrar galería">
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
      </div>

      <div className="flex min-h-0 flex-1 items-center gap-2 px-2 py-4 sm:gap-4 sm:px-6">
        <button type="button" onClick={anterior} className={`${claseBoton} hidden sm:grid`} aria-label="Foto anterior">
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m15 6-6 6 6 6" />
          </svg>
        </button>
        <figure className="flex min-h-0 min-w-0 flex-1 flex-col items-center justify-center">
          <img
            key={foto.src}
            src={foto.src}
            alt={foto.alt}
            width={foto.ancho}
            height={foto.alto}
            draggable="false"
            className="max-h-[72dvh] w-auto max-w-full rounded-2xl object-contain shadow-2xl select-none motion-safe:animate-aparecer"
          />
          <figcaption className="mt-4 text-center text-base text-white/90">{foto.pie}</figcaption>
        </figure>
        <button type="button" onClick={siguiente} className={`${claseBoton} hidden sm:grid`} aria-label="Foto siguiente">
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m9 6 6 6-6 6" />
          </svg>
        </button>
      </div>

      {/* En celular, los botones van abajo, al alcance del pulgar */}
      <div className="flex justify-center gap-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:hidden">
        <button type="button" onClick={anterior} className={claseBoton} aria-label="Foto anterior">
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m15 6-6 6 6 6" />
          </svg>
        </button>
        <button type="button" onClick={siguiente} className={claseBoton} aria-label="Foto siguiente">
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m9 6 6 6-6 6" />
          </svg>
        </button>
      </div>
    </div>
  );
}

function Miniatura({ foto, onAbrir }) {
  const inclinacion = useInclinacion(5);
  return (
    <li className="mb-3 break-inside-avoid sm:mb-4">
      <button
        type="button"
        {...inclinacion}
        onClick={onAbrir}
        aria-label={`Ver foto: ${foto.pie}`}
        className="group relative block w-full overflow-hidden rounded-3xl bg-porcelain transition-transform duration-300 ease-[var(--ease-salida)] [transform:perspective(900px)_rotateX(var(--rx,0deg))_rotateY(var(--ry,0deg))]"
      >
        <img
          src={foto.src}
          alt=""
          width={foto.ancho}
          height={foto.alto}
          loading="lazy"
          className="block h-auto w-full transition-transform duration-500 ease-[var(--ease-salida)] group-hover:scale-105"
        />
        {/* Brillo que sigue al puntero */}
        <span
          className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100 [background:radial-gradient(circle_at_var(--mx,50%)_var(--my,50%),rgb(255_255_255/0.28),transparent_45%)]"
          aria-hidden="true"
        />
        <span className="absolute inset-x-0 bottom-0 translate-y-1 bg-gradient-to-t from-chacra/85 to-transparent px-4 pt-10 pb-3 text-left text-sm text-white opacity-90 transition-[opacity,transform] duration-300 group-hover:translate-y-0 group-hover:opacity-100">
          {foto.pie}
        </span>
      </button>
    </li>
  );
}

export default function Galeria({ fotos }) {
  const [abierta, setAbierta] = useState(null);
  return (
    <>
      <ul className="columns-2 gap-3 sm:gap-4 md:columns-3 lg:columns-4">
        {fotos.map((foto, i) => (
          <Miniatura key={foto.src} foto={foto} onAbrir={() => setAbierta(i)} />
        ))}
      </ul>
      {abierta !== null && <Visor fotos={fotos} indice={abierta} onCambiar={setAbierta} onCerrar={() => setAbierta(null)} />}
    </>
  );
}
