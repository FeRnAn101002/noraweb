import { useCallback, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { api, mensajeError, soles } from '../../lib/api';
import { obtenerSocket } from '../../lib/socket';
import { useNegocio } from '../../lib/negocio';
import { Aviso } from '../../components/ui';

const SECCIONES = [
  { to: '/caja/cobrar', texto: 'Cobrar mesas', evento: 'cuenta:solicitada' },
  { to: '/caja/mostrador', texto: 'Para llevar', evento: 'mostrador:listo' },
  { to: '/caja/solicitudes', texto: 'Solicitudes', evento: 'solicitud:nueva' },
  { to: '/caja/yape', texto: 'Pagos Yape', evento: 'yape:reportado' },
  { to: '/caja/recojos', texto: 'Recojos web', evento: 'pedido:listo' },
  { to: '/caja/sesion', texto: 'Caja' },
];

// Contenedor de caja: estado de la sesión (abierta o cerrada) disponible para todas las pantallas
export default function CajaLayout() {
  const negocio = useNegocio();
  const location = useLocation();
  const [sesion, setSesion] = useState(undefined);
  const [error, setError] = useState('');
  const [avisos, setAvisos] = useState({});

  const recargarSesion = useCallback(() => {
    api
      .get('/caja/sesion')
      .then(({ data }) => {
        setSesion(data);
        setError('');
      })
      .catch((e) => setError(mensajeError(e)));
  }, []);

  useEffect(() => {
    recargarSesion();
    const socket = obtenerSocket();
    socket.on('caja:actualizada', recargarSesion);
    socket.on('yape:revisado', recargarSesion); // un Yape web confirmado suma al resumen de la caja
    // Puntos de aviso en las pestañas cuando llega algo nuevo
    const marcadores = SECCIONES.filter((s) => s.evento).map((s) => [s.evento, () => setAvisos((a) => ({ ...a, [s.to]: true }))]);
    marcadores.forEach(([ev, fn]) => socket.on(ev, fn));
    return () => {
      socket.off('caja:actualizada', recargarSesion);
      socket.off('yape:revisado', recargarSesion);
      marcadores.forEach(([ev, fn]) => socket.off(ev, fn));
    };
  }, [recargarSesion]);

  useEffect(() => {
    setAvisos((a) => ({ ...a, [location.pathname]: false }));
  }, [location.pathname]);

  const abierta = sesion?.abierta;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav className="-mx-1 flex gap-1 overflow-x-auto" aria-label="Secciones de caja">
          {SECCIONES.map((s) => (
            <NavLink
              key={s.to}
              to={s.to}
              className={({ isActive }) =>
                `relative rounded-sm px-3 py-2 text-sm whitespace-nowrap ${isActive ? 'bg-stone-900 text-white' : 'bg-white text-stone-700 hover:bg-mist'}`
              }
            >
              {s.texto}
              {avisos[s.to] && <span className="absolute -top-1 -right-1 h-3 w-3 rounded-full bg-red-500" aria-label="novedades" />}
            </NavLink>
          ))}
        </nav>
        {abierta && (
          <p className="text-sm text-stone-600">
            Caja abierta por <strong>{abierta.cajero.nombres}</strong> · efectivo esperado {soles(abierta.resumen.efectivoEsperado)}
          </p>
        )}
      </div>

      {error && <Aviso tipo="error">{error}</Aviso>}
      {sesion && !abierta && !['/caja/sesion', '/caja/yape', '/caja/solicitudes'].includes(location.pathname) && (
        <Aviso tipo="alerta">
          La caja está cerrada.{' '}
          <Link to="/caja/sesion" className="font-medium underline">
            Ábrela
          </Link>{' '}
          para poder cobrar.
        </Aviso>
      )}

      {sesion === undefined ? <p className="text-stone-500">Cargando caja…</p> : <Outlet context={{ sesion, recargarSesion, negocio }} />}
    </div>
  );
}
