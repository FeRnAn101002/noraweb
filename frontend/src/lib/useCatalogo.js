import { useEffect, useState } from 'react';
import { api, mensajeError } from './api';
import { obtenerSocket } from './socket';

// Catálogo con la disponibilidad del día elegido. RF02: se recarga en tiempo real cuando hay ventas.
export function useCatalogo(fecha) {
  const [catalogo, setCatalogo] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let vigente = true;
    const cargar = () =>
      api
        .get('/catalogo', { params: { fecha } })
        .then(({ data }) => {
          if (!vigente) return;
          setCatalogo(data);
          setError('');
        })
        .catch((e) => vigente && setError(mensajeError(e)));

    cargar();
    const socket = obtenerSocket();
    socket.on('stock:actualizado', cargar);
    // Si el servidor se cayó y vuelve, la conexión en vivo se restablece: recargamos sin que el cliente toque nada
    socket.on('connect', cargar);
    return () => {
      vigente = false;
      socket.off('stock:actualizado', cargar);
      socket.off('connect', cargar);
    };
  }, [fecha]);

  return { catalogo, error };
}
