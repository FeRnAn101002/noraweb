import { useEffect, useId, useRef } from 'react';

const ENFOCABLES = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Diálogo modal accesible: foco atrapado dentro, Escape y clic fuera lo cierran, el foco vuelve al
 * control que lo abrió y la página de fondo no se desplaza mientras está abierto.
 * En celular aparece como hoja inferior; en escritorio, centrado.
 */
export default function Dialogo({ titulo, sobretitulo, onCerrar, children, ancho = 'max-w-md' }) {
  const caja = useRef(null);
  const idTitulo = useId();

  useEffect(() => {
    const anterior = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    // Foco inicial: el elemento marcado con data-autofocus o el primero enfocable
    const inicial = caja.current.querySelector('[data-autofocus]') ?? caja.current.querySelector(ENFOCABLES);
    (inicial ?? caja.current).focus();

    function alTeclear(e) {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCerrar();
        return;
      }
      if (e.key !== 'Tab') return;
      const elementos = [...caja.current.querySelectorAll(ENFOCABLES)];
      if (!elementos.length) return;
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
    return () => {
      document.removeEventListener('keydown', alTeclear);
      document.body.style.overflow = overflow;
      anterior?.focus?.();
    };
    // onCerrar cambia en cada render del padre; el efecto solo debe correr al abrir y cerrar
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-ink/60 sm:items-center" onClick={onCerrar}>
      <div
        ref={caja}
        role="dialog"
        aria-modal="true"
        aria-labelledby={idTitulo}
        tabIndex={-1}
        className={`max-h-[90dvh] w-full overflow-y-auto bg-white p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] outline-none sm:p-8 ${ancho}`}
        onClick={(e) => e.stopPropagation()}
      >
        {sobretitulo && <p className="etiqueta text-charcoal">{sobretitulo}</p>}
        <h2 id={idTitulo} className="mt-1 text-3xl">
          {titulo}
        </h2>
        {children}
      </div>
    </div>
  );
}
