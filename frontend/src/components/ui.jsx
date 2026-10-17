// Componentes de interfaz compartidos. Estilo: superficies planas, tinta casi negra, esquinas de 2px en
// controles y 0px en tarjetas, etiquetas de botón en mayúsculas. Botones grandes para el personal que atiende de pie.
import { Children, cloneElement, isValidElement, useEffect, useId, useRef } from 'react';

const VARIANTES = {
  primario: 'bg-ink text-white hover:bg-ink-soft active:bg-chacra disabled:bg-stone-300 disabled:text-white',
  secundario: 'border border-ink bg-white text-ink hover:bg-mist active:bg-porcelain disabled:border-stone-300 disabled:text-stone-500',
  peligro: 'border border-red-700 bg-white text-red-700 hover:bg-red-50 active:bg-red-100',
  fantasma: 'text-charcoal hover:bg-mist hover:text-ink active:bg-porcelain',
  choclo: 'bg-maiz text-ink hover:bg-[#ffd23f] active:bg-maiz disabled:bg-stone-200 disabled:text-stone-500',
};

// Alturas mínimas táctiles: 40px (sm), 44px (md) y 48px (lg)
const TAMANOS = {
  sm: 'min-h-10 px-3 py-2 text-xs',
  md: 'min-h-11 px-5 py-2.5 text-[13px]',
  lg: 'min-h-12 px-6 py-3.5 text-sm',
};

export function Boton({ variante = 'secundario', tamano = 'md', className = '', ...props }) {
  return (
    <button
      className={`inline-flex items-center justify-center gap-2 rounded-full font-semibold tracking-[0.06em] uppercase transition-[background-color,color,transform] duration-150 active:scale-[0.98] disabled:cursor-not-allowed disabled:active:scale-100 ${VARIANTES[variante]} ${TAMANOS[tamano]} ${className}`}
      {...props}
    />
  );
}

/**
 * Etiqueta, ayuda y error de un campo. Al control hijo le agrega id, aria-invalid y aria-describedby
 * para que el lector de pantalla anuncie la ayuda y el error junto con el campo.
 */
export function Campo({ etiqueta, error, ayuda, children, className = '' }) {
  const id = useId();
  const idAyuda = `${id}-ayuda`;
  const idError = `${id}-error`;
  const unico = Children.count(children) === 1 && isValidElement(children) ? children : null;
  const describe = [error ? idError : null, ayuda && !error ? idAyuda : null, unico?.props['aria-describedby']].filter(Boolean).join(' ') || undefined;

  const control = unico
    ? cloneElement(unico, {
        id: unico.props.id ?? id,
        'aria-invalid': error ? true : unico.props['aria-invalid'],
        'aria-describedby': describe,
      })
    : children;

  return (
    <div className={`text-sm ${className}`}>
      <label htmlFor={unico ? (unico.props.id ?? id) : undefined} className="etiqueta block text-charcoal">
        {etiqueta}
      </label>
      <div className="mt-1.5">{control}</div>
      {ayuda && !error && (
        <p id={idAyuda} className="mt-1 text-xs text-stone-600">
          {ayuda}
        </p>
      )}
      {error && (
        <p id={idError} className="mt-1 flex items-start gap-1 text-xs font-medium text-red-700">
          <span aria-hidden="true">!</span>
          {error}
        </p>
      )}
    </div>
  );
}

// 16px en celular evita el zoom automático de iOS al tocar el campo; borde con 3:1 de contraste (WCAG 1.4.11)
export const claseInput =
  'w-full rounded-lg border border-steel bg-white px-3.5 py-2.5 text-base text-ink placeholder:text-stone-500 aria-[invalid=true]:border-red-700 focus:border-ink focus:ring-1 focus:ring-ink focus:outline-none sm:text-sm';

/**
 * Tras un envío fallido, lleva el foco al primer campo con error (con errores en línea ya visibles).
 * Solo actúa cuando aparece un error nuevo: borrar el error de un campo mientras se escribe no mueve el foco.
 * @param {object} errores  { campo: mensaje }
 */
export function useEnfocarError(errores) {
  const previos = useRef({});
  useEffect(() => {
    const antes = previos.current;
    previos.current = errores ?? {};
    const hayNuevo = Object.entries(errores ?? {}).some(([campo, mensaje]) => mensaje && mensaje !== antes[campo]);
    if (!hayNuevo) return;
    const id = requestAnimationFrame(() => document.querySelector('[aria-invalid="true"]')?.focus());
    return () => cancelAnimationFrame(id);
  }, [errores]);
}

export function Aviso({ tipo = 'info', children, className = '' }) {
  const estilos = {
    info: 'border-l-ink bg-mist text-ink',
    exito: 'border-l-emerald-700 bg-emerald-50 text-emerald-950',
    error: 'border-l-red-700 bg-red-50 text-red-900',
    alerta: 'border-l-maiz bg-maiz-soft text-maiz-deep',
  };
  return (
    <div role={tipo === 'error' ? 'alert' : 'status'} className={`border-l-4 px-4 py-3 text-sm ${estilos[tipo]} ${className}`}>
      {children}
    </div>
  );
}

export function Tarjeta({ className = '', ...props }) {
  return <section className={`rounded-2xl border border-porcelain bg-white p-5 sm:p-6 ${className}`} {...props} />;
}

export function Insignia({ color = 'stone', children }) {
  const colores = {
    stone: 'bg-mist text-charcoal ring-1 ring-stone-200',
    tinta: 'bg-ink text-white',
    verde: 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200',
    rojo: 'bg-red-50 text-red-800 ring-1 ring-red-200',
    ambar: 'bg-maiz-soft text-maiz-deep ring-1 ring-maiz/60',
    azul: 'bg-sky-50 text-sky-800 ring-1 ring-sky-200',
    violeta: 'bg-violet-50 text-violet-800 ring-1 ring-violet-200',
  };
  return (
    <span className={`inline-block rounded-full px-3 py-0.5 text-xs font-medium tracking-[0.04em] whitespace-nowrap uppercase ${colores[color]}`}>
      {children}
    </span>
  );
}

// Errores de validación de la API → { campo: mensaje }
export function erroresPorCampo(error) {
  const detalles = error?.response?.data?.detalles ?? [];
  return Object.fromEntries(detalles.map((d) => [d.campo, d.mensaje]));
}
