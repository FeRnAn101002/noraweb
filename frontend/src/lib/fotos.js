// Fotografías propias de Pastel de Choclo y Humitas Nora (sesión de fotos del negocio y su página de Facebook),
// optimizadas a WebP. Los originales de la sesión están en Imagenes/. La imagen que se cargue desde Administración siempre tiene prioridad sobre estas.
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
import entrada1280 from '../assets/fotos/entrada-pachia-1280.webp';
import entrada640 from '../assets/fotos/entrada-pachia-640.webp';
import salon1280 from '../assets/fotos/salon-1280.webp';
import salon640 from '../assets/fotos/salon-640.webp';
import logo320 from '../assets/fotos/logo-nora-320.webp';
import logo640 from '../assets/fotos/logo-nora-640.webp';
import galeriaChoclo from '../assets/fotos/galeria-choclo.webp';
import galeriaFuente from '../assets/fotos/galeria-fuente-entera.webp';
import galeriaMesa from '../assets/fotos/galeria-mesa.webp';
import galeriaFeria from '../assets/fotos/galeria-feria.webp';
import galeriaMuralPeru from '../assets/fotos/galeria-mural-peru-mucho-gusto.webp';
import galeriaPastelSalado from '../assets/fotos/galeria-pastel-salado.webp';
import galeriaSalonTecho from '../assets/fotos/galeria-salon-techo.webp';

const srcset = (chica, grande, anchoChica, anchoGrande) => ({ src: chica, srcSet: `${chica} ${anchoChica}w, ${grande} ${anchoGrande}w` });

export const LOGO = { ...srcset(logo320, logo640, 320, 640), ancho: 640, alto: 432 };

export const FOTOS = {
  portada: { ...srcset(portada600, portada1000, 600, 1000), ancho: 1000, alto: 1250, alt: 'Porción de pastel de choclo dulce con pasas sobre una tabla de madera' },
  humitasMesa: { ...srcset(humitasMesa500, humitasMesa900, 500, 900), ancho: 900, alto: 1124, alt: 'Humitas envueltas en panca sobre una tabla, junto a una porción de pastel, maní y pasas' },
  mural: { ...srcset(mural560, mural960, 560, 960), ancho: 960, alto: 720, alt: 'Mural de doña Nora Casilla Maldonado sosteniendo una fuente de pastel de choclo, entre choclos' },
  local: { ...srcset(entrada640, entrada1280, 640, 1280), ancho: 1280, alto: 721, alt: 'Terraza techada a la entrada del local en Pachía, con mesas y sillas de madera' },
  salon: { ...srcset(salon640, salon1280, 640, 1280), ancho: 1280, alto: 721, alt: 'Salón del local con techo de madera, paredes amarillas y mesas de madera' },
};

// Galería: fotos propias del negocio, en el orden en que se muestran
export const GALERIA = [
  { src: portada1000, ancho: 1000, alto: 1250, alt: FOTOS.portada.alt, pie: 'Pastel de choclo dulce, con pasas' },
  { src: galeriaFuente, ancho: 752, alto: 410, alt: 'Fuente entera de pastel de choclo recién horneada, con el sello de Nora', pie: 'La fuente entera, recién salida del horno' },
  { src: humitasMesa900, ancho: 900, alto: 1124, alt: FOTOS.humitasMesa.alt, pie: 'Humitas en panca' },
  { src: galeriaChoclo, ancho: 507, alto: 409, alt: 'Choclo de grano grande en primer plano', pie: 'Choclo del valle' },
  { src: galeriaPastelSalado, ancho: 900, alto: 1124, alt: 'Porción de pastel de choclo salado con pollo deshilachado, junto a humitas', pie: 'Pastel salado con pollo' },
  { src: galeriaFeria, ancho: 1100, alto: 825, alt: 'Puesto de Pastel de Choclo y Humitas Nora en una feria, con su banderola', pie: 'Nuestro puesto en una feria gastronómica' },
  { src: galeriaMesa, ancho: 432, alto: 788, alt: 'Porciones de pastel de choclo con choclo, maní y pasas en la mesa', pie: 'Lo que lleva el pastel' },
  { src: mural960, ancho: 960, alto: 720, alt: FOTOS.mural.alt, pie: 'Mural en homenaje a doña Nora' },
  { src: galeriaMuralPeru, ancho: 700, alto: 933, alt: 'Mural de una cocinera con mandil de Perú Mucho Gusto levantando una estatuilla', pie: 'Mural de Perú Mucho Gusto' },
  { src: salon1280, ancho: 1280, alto: 721, alt: FOTOS.salon.alt, pie: 'Nuestro salón' },
  { src: galeriaSalonTecho, ancho: 800, alto: 1421, alt: 'Techo de madera del salón, con lámpara colgante y ventanas', pie: 'El techo de madera del salón' },
  { src: entrada1280, ancho: 1280, alto: 721, alt: FOTOS.local.alt, pie: 'La terraza de la entrada, en Pachía' },
];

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
