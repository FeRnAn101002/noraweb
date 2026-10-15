import { Link, NavLink, Outlet } from 'react-router';
import { useAuth } from '../context/AuthContext';

const ENLACES_PERSONAL = [
  { to: '/mozo', texto: 'Salón', roles: ['MOZO'] },
  { to: '/cocina', texto: 'Cocina', roles: ['COCINA'] },
  { to: '/caja', texto: 'Caja', roles: ['CAJERO'] },
  { to: '/admin', texto: 'Administración', roles: [] },
];

export default function Layout() {
  const { usuario, cerrarSesion } = useAuth();
  const enlaces = usuario
    ? ENLACES_PERSONAL.filter((e) => usuario.rol === 'ADMIN' || e.roles.includes(usuario.rol))
    : [];

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-10 border-b border-choclo-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-3">
          <Link to="/" className="flex items-center gap-2 font-semibold text-choclo-900">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-choclo-600 text-white">N</span>
            <span className="hidden sm:inline">Pastel de Choclo Nora</span>
          </Link>
          <nav className="flex flex-1 gap-1 overflow-x-auto text-sm">
            {enlaces.map((e) => (
              <NavLink
                key={e.to}
                to={e.to}
                className={({ isActive }) =>
                  `rounded-md px-3 py-1.5 whitespace-nowrap ${isActive ? 'bg-choclo-100 text-choclo-900' : 'text-stone-600 hover:bg-stone-100'}`
                }
              >
                {e.texto}
              </NavLink>
            ))}
          </nav>
          {usuario ? (
            <div className="flex items-center gap-3 text-sm">
              <span className="hidden text-stone-600 md:inline">{usuario.nombres}</span>
              <button onClick={cerrarSesion} className="rounded-md border border-stone-300 px-3 py-1.5 hover:bg-stone-100">
                Salir
              </button>
            </div>
          ) : (
            <Link to="/ingresar" className="rounded-md bg-choclo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-choclo-700">
              Ingresar
            </Link>
          )}
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
        <Outlet />
      </main>

      <footer className="border-t border-stone-200 bg-white text-xs text-stone-500">
        <div className="mx-auto flex max-w-6xl flex-wrap gap-x-6 gap-y-2 px-4 py-4">
          <span>Pachía, Tacna · Precios incluyen IGV</span>
          <Link to="/libro-reclamaciones" className="hover:text-stone-800">Libro de Reclamaciones</Link>
          <Link to="/terminos" className="hover:text-stone-800">Términos y condiciones</Link>
          <Link to="/privacidad" className="hover:text-stone-800">Política de privacidad</Link>
        </div>
      </footer>
    </div>
  );
}
