import { LOGO } from '../lib/fotos';

// Logo real del negocio: óvalo verde festoneado con tres choclos y "Nora" en letra manuscrita
export default function Marca({ tamano = 'md', className = '' }) {
  const alto = { sm: 'h-10', md: 'h-[52px] sm:h-[60px]', lg: 'h-24 sm:h-28' }[tamano];
  return (
    <img
      src={LOGO.src}
      srcSet={LOGO.srcSet}
      sizes={tamano === 'lg' ? '180px' : '90px'}
      width={LOGO.ancho}
      height={LOGO.alto}
      alt="Pastel de Choclo y Humitas Nora"
      className={`w-auto ${alto} ${className}`}
    />
  );
}
