// Logotipo tipográfico: "NORA" en la display condensada con un grano de maíz como acento
export default function Marca({ tamano = 'md', invertida = false, className = '' }) {
  const t = tamano === 'lg' ? { nombre: 'text-5xl', sub: 'text-[11px]', grano: 'h-3 w-2.5' } : { nombre: 'text-[30px]', sub: 'text-[10px]', grano: 'h-2.5 w-2' };
  return (
    <span className={`inline-flex flex-col items-center leading-none ${invertida ? 'text-white' : 'text-ink'} ${className}`}>
      <span className={`titular flex items-start gap-0.5 ${t.nombre}`}>
        NORA
        <span className={`mt-0.5 inline-block rounded-full bg-maiz ${t.grano}`} aria-hidden="true" />
      </span>
      <span className={`mt-1 font-medium tracking-[0.24em] uppercase ${t.sub} ${invertida ? 'text-white/70' : 'text-charcoal'}`}>Pastel de choclo · Pachía</span>
    </span>
  );
}
