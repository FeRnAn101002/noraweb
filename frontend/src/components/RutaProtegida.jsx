import { Navigate, Outlet, useLocation } from 'react-router';
import { useAuth } from '../context/AuthContext';

export default function RutaProtegida({ roles }) {
  const { usuario, cargando } = useAuth();
  const location = useLocation();

  if (cargando) return <p className="p-8 text-center text-stone-500">Cargando…</p>;
  if (!usuario) return <Navigate to="/ingresar" replace state={{ desde: location.pathname }} />;
  if (usuario.debeCambiarClave) return <Navigate to="/cambiar-clave" replace />;
  if (roles && usuario.rol !== 'ADMIN' && !roles.includes(usuario.rol)) {
    return <p className="p-8 text-center text-red-700">No tienes permiso para ver esta sección.</p>;
  }
  return <Outlet />;
}
