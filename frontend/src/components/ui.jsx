// Componentes de interfaz compartidos (botones grandes para el personal que atiende de pie)

const VARIANTES = {
  primario: 'bg-choclo-600 text-white hover:bg-choclo-700 disabled:bg-stone-300',
  secundario: 'border border-stone-300 bg-white text-stone-800 hover:bg-stone-100 disabled:text-stone-400',
  peligro: 'border border-red-300 bg-white text-red-700 hover:bg-red-50',
  fantasma: 'text-stone-600 hover:bg-stone-100',
};

export function Boton({ variante = 'secundario', tamano = 'md', className = '', ...props }) {
  const tamanos = { sm: 'px-2.5 py-1 text-sm', md: 'px-4 py-2 text-sm', lg: 'px-5 py-3 text-base' };
  return (
    <button
      className={`inline-flex items-center justify-center gap-2 rounded-lg font-medium transition disabled:cursor-not-allowed ${VARIANTES[variante]} ${tamanos[tamano]} ${className}`}
      {...props}
    />
  );
}

export function Campo({ etiqueta, error, ayuda, children, className = '' }) {
  return (
    <label className={`block text-sm ${className}`}>
      <span className="text-stone-700">{etiqueta}</span>
      <div className="mt-1">{children}</div>
      {ayuda && !error && <span className="mt-1 block text-xs text-stone-500">{ayuda}</span>}
      {error && <span className="mt-1 block text-xs text-red-700">{error}</span>}
    </label>
  );
}

export const claseInput =
  'w-full rounded-lg border border-stone-300 bg-white px-3 py-2 focus:border-choclo-500 focus:ring-2 focus:ring-choclo-200 focus:outline-none';

export function Aviso({ tipo = 'info', children, className = '' }) {
  const estilos = {
    info: 'bg-sky-50 text-sky-900 border-sky-200',
    exito: 'bg-emerald-50 text-emerald-900 border-emerald-200',
    error: 'bg-red-50 text-red-800 border-red-200',
    alerta: 'bg-amber-50 text-amber-900 border-amber-200',
  };
  return (
    <div role={tipo === 'error' ? 'alert' : 'status'} className={`rounded-lg border px-4 py-3 text-sm ${estilos[tipo]} ${className}`}>
      {children}
    </div>
  );
}

export function Tarjeta({ className = '', ...props }) {
  return <section className={`rounded-xl border border-stone-200 bg-white p-4 sm:p-5 ${className}`} {...props} />;
}

export function Insignia({ color = 'stone', children }) {
  const colores = {
    stone: 'bg-stone-100 text-stone-700',
    verde: 'bg-emerald-100 text-emerald-800',
    rojo: 'bg-red-100 text-red-800',
    ambar: 'bg-amber-100 text-amber-900',
    azul: 'bg-sky-100 text-sky-800',
    violeta: 'bg-violet-100 text-violet-800',
  };
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${colores[color]}`}>{children}</span>;
}

// Errores de validación de la API → { campo: mensaje }
export function erroresPorCampo(error) {
  const detalles = error?.response?.data?.detalles ?? [];
  return Object.fromEntries(detalles.map((d) => [d.campo, d.mensaje]));
}
