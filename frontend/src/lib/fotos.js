// Fotografías propias de Pastel de Choclo y Humitas Nora (publicadas por el negocio en su página de Facebook),
// optimizadas a WebP. La imagen que se cargue desde Administración siempre tiene prioridad sobre estas.
import portada1000 from '../assets/fotos/portada-pastel-dulce-1000.webp';
import portada600 from '../assets/fotos/portada-pastel-dulce-600.webp';
import pastelDulce from '../assets/fotos/pastel-dulce.webp';
import pastelSalado from '../assets/fotos/pastel-salado.webp';
import humitas from '../assets/fotos/humitas.webp';
import fuenteEntera from '../assets/fotos/fuente-entera.webp';
import humitasMesa900 from '../assets/fotos/humitas-mesa-900.webp';
import humitasMesa500 from '../assets/fotos/humitas-mesa-500.webp';
import mural960 from '../assets/fotos/mural-dona-nora-960.webp';
import mural560 from '../assets/fotos/mural-dona-nora-560.webp';
import local768 from '../assets/fotos/local-pachia-768.webp';
import local480 from '../assets/fotos/local-pachia-480.webp';
import logo320 from '../assets/fotos/logo-nora-320.webp';
import logo640 from '../assets/fotos/logo-nora-640.webp';

const srcset = (chica, grande, anchoChica, anchoGrande) => ({ src: chica, srcSet: `${chica} ${anchoChica}w, ${grande} ${anchoGrande}w` });

export const LOGO = { ...srcset(logo320, logo640, 320, 640), ancho: 640, alto: 432 };

export const FOTOS = {
  portada: { ...srcset(portada600, portada1000, 600, 1000), ancho: 1000, alto: 1250, alt: 'Porción de pastel de choclo dulce con pasas sobre una tabla de madera' },
  humitasMesa: { ...srcset(humitasMesa500, humitasMesa900, 500, 900), ancho: 900, alto: 1125, alt: 'Humitas envueltas en panca sobre una tabla, junto a una porción de pastel' },
  mural: { ...srcset(mural560, mural960, 560, 960), ancho: 960, alto: 720, alt: 'Mural de doña Nora Casilla Maldonado sosteniendo una fuente de pastel de choclo, entre choclos' },
  local: { ...srcset(local480, local768, 480, 768), ancho: 768, alto: 758, alt: 'Entrada del local en Pachía con el letrero de Pastel de Choclo y Humitas Nora' },
};

// Foto según el nombre del producto (lo más específico primero). Bebidas: pendientes de foto propia.
const POR_PRODUCTO = [
  [/fuente entera/i, fuenteEntera],
  [/pastel.*(salado|pollo)/i, pastelSalado],
  [/pastel/i, pastelDulce],
  [/humita/i, humitas],
];

export function fotoProducto(producto) {
  if (producto.imagenUrl) return producto.imagenUrl;
  return POR_PRODUCTO.find(([patron]) => patron.test(producto.nombre))?.[1] ?? null;
}
