import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, sesion } from '../lib/api';
import { reconectarSocket } from '../lib/socket';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [usuario, setUsuario] = useState(null);
  const [cargando, setCargando] = useState(Boolean(sesion.token()));

  useEffect(() => {
    if (!sesion.token()) return;
    api
      .get('/auth/me')
      .then(({ data }) => setUsuario(data))
      .catch(() => sesion.cerrar())
      .finally(() => setCargando(false));
  }, []);

  const iniciarSesion = useCallback(async (ruta, credenciales) => {
    const { data } = await api.post(ruta, credenciales);
    sesion.guardar(data.token);
    setUsuario(data.usuario);
    reconectarSocket();
    return data.usuario;
  }, []);

  const cerrarSesion = useCallback(() => {
    sesion.cerrar();
    setUsuario(null);
    reconectarSocket();
  }, []);

  const valor = useMemo(
    () => ({ usuario, cargando, iniciarSesion, cerrarSesion }),
    [usuario, cargando, iniciarSesion, cerrarSesion],
  );

  return <AuthContext.Provider value={valor}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}

// Pantalla de inicio de cada rol después de iniciar sesión
export const INICIO_POR_ROL = {
  ADMIN: '/admin',
  CAJERO: '/caja',
  COCINA: '/cocina',
  MOZO: '/mozo',
  CLIENTE: '/',
};
