import { useEffect, useRef, useState } from 'react';

/**
 * Marca un elemento como visible la primera vez que entra en pantalla, para disparar una sola animación
 * de entrada (data-visible). Con movimiento reducido, el CSS ya lo muestra en su estado final.
 */
export function useRevelar({ umbral = 0.2 } = {}) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || visible) return;
    if (!('IntersectionObserver' in window)) return setVisible(true);
    const observador = new IntersectionObserver(
      ([entrada]) => {
        if (entrada.isIntersecting) {
          setVisible(true);
          observador.disconnect();
        }
      },
      { threshold: umbral },
    );
    observador.observe(el);
    return () => observador.disconnect();
  }, [umbral, visible]);

  return [ref, visible];
}
