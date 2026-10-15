import axios from 'axios';

const CLAVE_TOKEN = 'noraweb.token';

export const sesion = {
  token: () => {
    try {
      return localStorage.getItem(CLAVE_TOKEN);
    } catch {
      return null;
    }
  },
  guardar: (token) => {
    try {
      localStorage.setItem(CLAVE_TOKEN, token);
    } catch {
      /* almacenamiento no disponible */
    }
  },
  cerrar: () => {
    try {
      localStorage.removeItem(CLAVE_TOKEN);
    } catch {
      /* almacenamiento no disponible */
    }
  },
};

export const api = axios.create({ baseURL: '/api' });

api.interceptors.request.use((config) => {
  const token = sesion.token();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Devuelve el mensaje de error de la API o uno genérico
export function mensajeError(error) {
  return error?.response?.data?.error ?? 'No se pudo conectar con el servidor. Revisa tu conexión.';
}

export const soles = (n) =>
  new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' }).format(n);
