import { useCallback, useEffect, useRef, useState } from 'react';

// Efectos que siguen al mouse. Solo se activan con un puntero fino (mouse o trackpad) y si la persona no pidió
// movimiento reducido: en celulares y con movimiento reducido los elementos se quedan quietos.
const CONSULTA = '(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)';

export function usePunteroFino() {
  const [activo, setActivo] = useState(() => typeof window !== 'undefined' && window.matchMedia?.(CONSULTA).matches);
  useEffect(() => {
    const mq = window.matchMedia?.(CONSULTA);
    if (!mq) return;
    const cambiar = () => setActivo(mq.matches);
    mq.addEventListener('change', cambiar);
    return () => mq.removeEventListener('change', cambiar);
  }, []);
  return activo;
}

// Posición del puntero dentro del elemento, de -1 a 1 en cada eje, escrita como variables CSS (--px, --py) y en
// porcentaje (--mx, --my). Se actualiza una vez por cuadro para no recalcular estilos en cada evento.
function usePosicionPuntero(alMover) {
  const ref = useRef(null);
  const cuadro = useRef(0);
  const activo = usePunteroFino();

  const onPointerMove = useCallback(
    (e) => {
      if (!activo || e.pointerType !== 'mouse') return;
      const el = ref.current;
      const { clientX, clientY } = e;
      cancelAnimationFrame(cuadro.current);
      cuadro.current = requestAnimationFrame(() => {
        const r = el.getBoundingClientRect();
        const x = ((clientX - r.left) / r.width) * 2 - 1;
        const y = ((clientY - r.top) / r.height) * 2 - 1;
        el.style.setProperty('--px', x.toFixed(3));
        el.style.setProperty('--py', y.toFixed(3));
        el.style.setProperty('--mx', `${((x + 1) * 50).toFixed(1)}%`);
        el.style.setProperty('--my', `${((y + 1) * 50).toFixed(1)}%`);
        alMover?.(el, x, y);
      });
    },
    [activo, alMover],
  );

  const onPointerLeave = useCallback(() => {
    cancelAnimationFrame(cuadro.current);
    const el = ref.current;
    if (!el) return;
    el.style.setProperty('--px', '0');
    el.style.setProperty('--py', '0');
    alMover?.(el, 0, 0);
  }, [alMover]);

  return { ref, onPointerMove, onPointerLeave };
}

// Portada: las capas se desplazan según su profundidad (cada capa usa var(--px) y var(--py) en su propio estilo)
export const useParallax = () => usePosicionPuntero();

// Tarjeta que se inclina hacia el puntero, con un brillo que lo sigue
export function useInclinacion(grados = 6) {
  const alMover = useCallback(
    (el, x, y) => {
      el.style.setProperty('--rx', `${(-y * grados).toFixed(2)}deg`);
      el.style.setProperty('--ry', `${(x * grados).toFixed(2)}deg`);
    },
    [grados],
  );
  return usePosicionPuntero(alMover);
}

// Botón que se deja atraer un poco por el puntero (usar en uno o dos botones principales por pantalla)
export function useMagnetico(fuerza = 0.3) {
  const alMover = useCallback(
    (el, x, y) => {
      const r = el.getBoundingClientRect();
      el.style.setProperty('--tx', `${((x * r.width) / 2) * fuerza}px`);
      el.style.setProperty('--ty', `${((y * r.height) / 2) * fuerza}px`);
    },
    [fuerza],
  );
  return usePosicionPuntero(alMover);
}
