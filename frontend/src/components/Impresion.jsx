import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

// Imprime uno o varios tickets con window.print(). El contenido se pinta en un portal fuera de la app
// y los estilos de impresión (index.css) ocultan todo lo demás.
export function useImpresion() {
  const [contenido, setContenido] = useState(null);

  useEffect(() => {
    if (!contenido) return undefined;
    const limpiar = () => setContenido(null);
    window.addEventListener('afterprint', limpiar);
    // Espera a que el portal se pinte antes de abrir el diálogo
    const id = setTimeout(() => window.print(), 80);
    return () => {
      clearTimeout(id);
      window.removeEventListener('afterprint', limpiar);
    };
  }, [contenido]);

  const imprimir = useCallback((nodo) => setContenido(nodo), []);
  const zona = contenido ? createPortal(<div className="zona-impresion">{contenido}</div>, document.body) : null;
  return { imprimir, zona };
}
