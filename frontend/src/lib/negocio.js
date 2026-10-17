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

// Redes del negocio y búsqueda en el mapa (sin datos de la persona que visita la página)
export const REDES = {
  facebook: 'https://www.facebook.com/pastelnora/',
  instagram: 'https://www.instagram.com/pasteldechoclonora/',
  mapa: 'https://www.google.com/maps/search/?api=1&query=Pastel%20de%20Choclo%20Nora%20Pach%C3%ADa%20Tacna',
};

const horaLima = () => new Intl.DateTimeFormat('es-PE', { timeZone: 'America/Lima', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date());

// ¿Está abierto ahora, según el horario configurado en Administración? Se revisa cada minuto.
export function useAtencion(horario) {
  const [hora, setHora] = useState(horaLima);
  useEffect(() => {
    const id = setInterval(() => setHora(horaLima()), 60_000);
    return () => clearInterval(id);
  }, []);
  const apertura = horario?.apertura ?? '10:00';
  const cierre = horario?.cierre ?? '18:00';
  const abierto = hora >= apertura && hora < cierre;
  return { abierto, texto: abierto ? `Abierto ahora · hasta las ${cierre}` : `Cerrado · abrimos a las ${apertura}` };
}
