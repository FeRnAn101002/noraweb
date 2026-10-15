import { Link, NavLink, Outlet } from 'react-router';
import { useAuth } from '../context/AuthContext';
import { useCarrito } from '../context/CarritoContext';

const ENLACES = [
  { to: '/pedidos', texto: 'Mis pedidos', roles: ['CLIENTE'], soloRol: true },
  { to: '/mozo', texto: 'Salón', roles: ['MOZO'] },
  { to: '/cocina', texto: 'Cocina', roles: ['COCINA'] },
  { to: '/caja', texto: 'Caja', roles: ['CAJERO'] },
  { to: '/admin', texto: 'Administración', roles: [] },
];

export default function Layout() {
  const { usuario, cerrarSesion } = useAuth();
  const { unidades } = useCarrito();
  const enlaces = usuario
    ? ENLACES.filter((e) => e.roles.includes(usuario.rol) || (usuario.rol === 'ADMIN' && !e.soloRol))
    : [];
  const esPersonal = usuario && usuario.rol !== 'CLIENTE';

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
          {!esPersonal && (
            <Link to="/carrito" className="relative rounded-md px-2 py-1.5 text-stone-700 hover:bg-stone-100" aria-label={`Carrito, ${unidades} productos`}>
              <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                <path d="M3 4h2l2.4 11.2a1 1 0 0 0 1 .8h9.2a1 1 0 0 0 1-.8L20 8H6.2" strokeLinecap="round" strokeLinejoin="round" />
                <circle cx="9.5" cy="19.5" r="1.3" />
                <circle cx="17" cy="19.5" r="1.3" />
              </svg>
              {unidades > 0 && (
                <span className="absolute -top-1 -right-1 grid h-5 min-w-5 place-items-center rounded-full bg-choclo-600 px-1 text-xs font-semibold text-white">
                  {unidades}
                </span>
              )}
            </Link>
          )}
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
          <Link
            to="/libro-reclamaciones"
            className="inline-flex items-center gap-1.5 rounded-md border border-stone-300 px-2 py-1 font-medium text-stone-700 hover:bg-stone-100"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5v-15Z" strokeLinejoin="round" />
              <path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5" strokeLinejoin="round" />
              <path d="M8 7h8M8 10.5h6" strokeLinecap="round" />
            </svg>
            Libro de Reclamaciones
          </Link>
          <Link to="/terminos" className="hover:text-stone-800">Términos y condiciones</Link>
          <Link to="/privacidad" className="hover:text-stone-800">Política de privacidad</Link>
        </div>
      </footer>
    </div>
  );
}
