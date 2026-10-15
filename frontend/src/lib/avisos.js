// Avisos para el personal: sonido corto (Web Audio, sin archivos) y vibración en celulares.
// Los navegadores solo permiten sonido después de que la persona tocó la pantalla al menos una vez.
let contexto = null;

export function activarSonido() {
  try {
    contexto ??= new (window.AudioContext || window.webkitAudioContext)();
    if (contexto.state === 'suspended') contexto.resume();
    return true;
  } catch {
    return false;
  }
}

export function sonar({ veces = 2, frecuencia = 880 } = {}) {
  if (!contexto || contexto.state !== 'running') return;
  for (let i = 0; i < veces; i++) {
    const osc = contexto.createOscillator();
    const gan = contexto.createGain();
    osc.frequency.value = frecuencia;
    osc.connect(gan).connect(contexto.destination);
    const inicio = contexto.currentTime + i * 0.25;
    gan.gain.setValueAtTime(0.25, inicio);
    gan.gain.exponentialRampToValueAtTime(0.001, inicio + 0.2);
    osc.start(inicio);
    osc.stop(inicio + 0.2);
  }
}

export function vibrar(patron = [200, 100, 200]) {
  try {
    navigator.vibrate?.(patron);
  } catch {
    /* sin soporte */
  }
}

export const sonidoActivo = () => contexto?.state === 'running';

// Minutos transcurridos desde una fecha
export const minutosDesde = (fecha, ahora = Date.now()) => Math.max(0, Math.floor((ahora - new Date(fecha)) / 60000));
