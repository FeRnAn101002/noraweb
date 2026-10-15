// Componentes de interfaz compartidos. Estilo: superficies planas, tinta casi negra, esquinas de 2px en
// controles y 0px en tarjetas, etiquetas de botón en mayúsculas. Botones grandes para el personal que atiende de pie.

const VARIANTES = {
  primario: 'bg-ink text-white hover:bg-ink-soft disabled:bg-stone-300 disabled:text-white',
  secundario: 'border border-ink bg-white text-ink hover:bg-mist disabled:border-stone-300 disabled:text-stone-400',
  peligro: 'border border-red-700 bg-white text-red-700 hover:bg-red-50',
  fantasma: 'text-charcoal hover:bg-mist hover:text-ink',
};

export function Boton({ variante = 'secundario', tamano = 'md', className = '', ...props }) {
  const tamanos = {
    sm: 'px-3 py-1.5 text-[12px]',
    md: 'px-5 py-2.5 text-[13px]',
    lg: 'px-6 py-3.5 text-sm',
  };
  return (
    <button
      className={`inline-flex items-center justify-center gap-2 rounded-sm font-medium tracking-[0.06em] uppercase transition-colors disabled:cursor-not-allowed ${VARIANTES[variante]} ${tamanos[tamano]} ${className}`}
      {...props}
    />
  );
}

export function Campo({ etiqueta, error, ayuda, children, className = '' }) {
  return (
    <label className={`block text-sm ${className}`}>
      <span className="etiqueta text-charcoal">{etiqueta}</span>
      <div className="mt-1.5">{children}</div>
      {ayuda && !error && <span className="mt-1 block text-xs text-stone-500">{ayuda}</span>}
      {error && <span className="mt-1 block text-xs text-red-700">{error}</span>}
    </label>
  );
}

export const claseInput =
  'w-full rounded-sm border border-steel/60 bg-white px-3.5 py-2.5 text-ink placeholder:text-stone-400 focus:border-ink focus:ring-1 focus:ring-ink focus:outline-none';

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
  return <section className={`border border-stone-200 bg-white p-5 sm:p-6 ${className}`} {...props} />;
}

export function Insignia({ color = 'stone', children }) {
  const colores = {
    stone: 'bg-mist text-charcoal ring-1 ring-stone-200',
    tinta: 'bg-ink text-white',
    verde: 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200',
    rojo: 'bg-red-50 text-red-800 ring-1 ring-red-200',
    ambar: 'bg-maiz-soft text-maiz-deep ring-1 ring-maiz/30',
    azul: 'bg-sky-50 text-sky-800 ring-1 ring-sky-200',
    violeta: 'bg-violet-50 text-violet-800 ring-1 ring-violet-200',
  };
  return (
    <span className={`inline-block rounded-full px-3 py-0.5 text-[11px] font-medium tracking-[0.04em] whitespace-nowrap uppercase ${colores[color]}`}>
      {children}
    </span>
  );
}

// Errores de validación de la API → { campo: mensaje }
export function erroresPorCampo(error) {
  const detalles = error?.response?.data?.detalles ?? [];
  return Object.fromEntries(detalles.map((d) => [d.campo, d.mensaje]));
}
