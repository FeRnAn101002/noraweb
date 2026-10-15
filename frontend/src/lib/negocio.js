import { useEffect, useState } from 'react';
import { api } from './api';

// Datos públicos del negocio (razón social, RUC, dirección…), cacheados en memoria
let cache = null;

export function useNegocio() {
  const [negocio, setNegocio] = useState(cache);
  useEffect(() => {
    if (cache) return;
    api
      .get('/negocio')
      .then(({ data }) => {
        cache = data;
        setNegocio(data);
      })
      .catch(() => setNegocio({ nombre: 'Pastel de Choclo y Humitas Nora', direccion: 'Pachía, Tacna' }));
  }, []);
  return negocio;
}

export const limpiarCacheNegocio = () => {
  cache = null;
};
