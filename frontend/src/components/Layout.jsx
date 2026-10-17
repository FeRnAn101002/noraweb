import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { useAuth } from '../context/AuthContext';
import { useCarrito } from '../context/CarritoContext';
import { REDES, useAtencion, useNegocio } from '../lib/negocio';
import Marca from './Marca';

const ENLACES = [
  { to: '/', texto: 'Catálogo', publico: true, fin: true },
  { to: '/#nuestra-historia', texto: 'Historia', publico: true, ancla: true },
  { to: '/#galeria', texto: 'Galería', publico: true, ancla: true },
  { to: '/#como-funciona', texto: 'Cómo funciona', publico: true, ancla: true },
  { to: '/pedidos', texto: 'Mis pedidos', roles: ['CLIENTE'], soloRol: true },
  { to: '/mozo', texto: 'Salón', roles: ['MOZO'] },
  { to: '/cocina', texto: 'Cocina', roles: ['COCINA'] },
  { to: '/caja', texto: 'Caja', roles: ['CAJERO'] },
  { to: '/admin', texto: 'Administración', roles: [] },
];

const claseNav = ({ isActive }) =>
  `inline-flex min-h-10 items-center rounded-full px-3.5 text-[13px] font-medium tracking-[0.08em] whitespace-nowrap uppercase transition-colors duration-150 ${
    isActive ? 'bg-maiz text-ink' : 'text-charcoal hover:bg-mist hover:text-ink'
  }`;

function Icono({ children, ...props }) {
  return (
    <svg viewBox="0 0 24 24" className="h-[22px] w-[22px]" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      {children}
    </svg>
  );
}

function EnlacesNav({ enlaces }) {
  return enlaces.map((e) =>
    e.ancla ? (
      <a key={e.to} href={e.to} className={claseNav({ isActive: false })}>
        {e.texto}
      </a>
    ) : (
      <NavLink key={e.to} to={e.to} end={e.fin} className={claseNav}>
        {e.texto}
      </NavLink>
    ),
  );
}

function ColumnaPie({ titulo, children }) {
  return (
    <div>
      <p className="etiqueta mb-4 text-maiz">{titulo}</p>
      <ul className="space-y-1 text-sm text-white/80 [&_a]:inline-block [&_a]:py-2.5 [&_a]:transition-colors [&_a:hover]:text-white">{children}</ul>
    </div>
  );
}

export default function Layout() {
  const { usuario, cerrarSesion } = useAuth();
  const { unidades } = useCarrito();
  const negocio = useNegocio();
  const { pathname } = useLocation();
  const esPersonal = usuario && usuario.rol !== 'CLIENTE';
  const enlaces = ENLACES.filter((e) =>
    e.publico ? !esPersonal : usuario && (e.roles.includes(usuario.rol) || (usuario.rol === 'ADMIN' && !e.soloRol)),
  );
  const inicio = pathname === '/';
  const horario = negocio?.horario ? `${negocio.horario.apertura} a ${negocio.horario.cierre}` : '10:00 a 18:00';
  const atencion = useAtencion(negocio?.horario);

  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#contenido"
        className="sr-only z-50 bg-ink text-sm font-medium text-white focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:px-4 focus:py-3"
      >
        Saltar al contenido
      </a>
      {!esPersonal && (
        <div className="sobre-oscuro bg-chacra px-4 py-2 text-center text-xs text-white print:hidden">
          <span className={`mr-2 inline-block h-2 w-2 rounded-full align-middle ${atencion.abierto ? 'bg-panca motion-safe:animate-latido' : 'bg-white/50'}`} aria-hidden="true" />
          <strong className="font-semibold">{atencion.texto}</strong>
          <span className="hidden sm:inline"> · Pide con anticipación y recoge sin hacer cola en Pachía, Tacna</span>
        </div>
      )}

      <header className="sticky top-0 z-20 border-b border-porcelain bg-crema/95 backdrop-blur print:hidden">
        <div className="mx-auto grid h-[78px] max-w-7xl grid-cols-[1fr_auto_1fr] items-center gap-4 px-4 sm:px-6">
          <nav className="hidden items-center gap-1 md:flex" aria-label="Principal">
            <EnlacesNav enlaces={enlaces} />
          </nav>
          <div className="md:hidden" />

          <Link to="/" aria-label="Pastel de Choclo y Humitas Nora, inicio" className="rounded-full transition-transform duration-200 hover:-rotate-2 hover:scale-105">
            <Marca />
          </Link>

          <div className="flex items-center justify-end gap-1 text-ink">
            {usuario ? (
              <>
                <span className="mr-2 hidden text-[13px] text-charcoal lg:inline">{usuario.nombres}</span>
                <button onClick={cerrarSesion} className="grid h-11 w-11 place-items-center rounded-full hover:bg-porcelain active:bg-maiz-soft" aria-label="Cerrar sesión" title="Cerrar sesión">
                  <Icono>
                    <path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H4" />
                  </Icono>
                </button>
              </>
            ) : (
              <Link to="/ingresar" className="grid h-11 w-11 place-items-center rounded-full hover:bg-porcelain active:bg-maiz-soft" aria-label="Ingresar a mi cuenta" title="Ingresar">
                <Icono>
                  <circle cx="12" cy="8" r="4" />
                  <path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" />
                </Icono>
              </Link>
            )}
            {!esPersonal && (
              <Link to="/carrito" className="relative grid h-11 w-11 place-items-center rounded-full hover:bg-porcelain active:bg-maiz-soft" aria-label={`Carrito, ${unidades} productos`}>
                <Icono>
                  <path d="M5 8h14l-1.2 11.1a1 1 0 0 1-1 .9H7.2a1 1 0 0 1-1-.9L5 8Z" />
                  <path d="M9 8V6a3 3 0 0 1 6 0v2" />
                </Icono>
                {unidades > 0 && (
                  // La clave cambia con la cantidad: el contador rebota cada vez que agregas algo
                  <span key={unidades} aria-hidden="true" className="absolute top-0.5 right-0 grid h-5 min-w-5 place-items-center rounded-full bg-maiz px-1 text-[11px] leading-none font-bold text-ink tabular-nums ring-2 ring-crema motion-safe:animate-rebote">
                    {unidades}
                  </span>
                )}
              </Link>
            )}
          </div>
        </div>

        {enlaces.length > 0 && (
          <nav className="flex gap-1 overflow-x-auto border-t border-porcelain px-3 py-1.5 [scrollbar-width:none] md:hidden" aria-label="Principal (móvil)">
            <EnlacesNav enlaces={enlaces} />
          </nav>
        )}
      </header>

      <main id="contenido" tabIndex={-1} className={`outline-none ${inicio ? 'flex-1' : 'mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 sm:py-10'}`}>
        <Outlet />
      </main>

      <footer className="sobre-oscuro bg-chacra text-white print:hidden">
        {/* El personal ve solo la barra inferior; los clientes, el pie completo de la tienda */}
        <div className={`mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr_1.2fr] ${esPersonal ? 'hidden' : ''}`}>
          <div className="space-y-4">
            <Marca />
            <p className="max-w-xs text-sm text-white/80">
              Pastel de choclo y humitas hechos cada madrugada en Pachía con la receta de doña Nora, desde 1993.
            </p>
          </div>
          <ColumnaPie titulo="Tienda">
            <li>
              <Link to="/">
                Catálogo del día
              </Link>
            </li>
            <li>
              <Link to="/carrito">
                Carrito
              </Link>
            </li>
            <li>
              <Link to="/pedidos">
                Mis pedidos
              </Link>
            </li>
          </ColumnaPie>
          <ColumnaPie titulo="Ayuda">
            <li>
              <a href="/#como-funciona">
                Cómo funciona
              </a>
            </li>
            <li>
              <Link to="/terminos">
                Términos y condiciones
              </Link>
            </li>
            <li>
              <Link to="/privacidad">
                Política de privacidad
              </Link>
            </li>
          </ColumnaPie>
          <ColumnaPie titulo="Visítanos">
            <li>{negocio?.direccion ?? 'Pachía, Tacna'}</li>
            <li>Todos los días de {horario}</li>
            {negocio?.telefono && <li>{negocio.telefono}</li>}
            {negocio?.email && (
              <li>
                <a href={`mailto:${negocio.email}`}>
                  {negocio.email}
                </a>
              </li>
            )}
            <li className="flex flex-wrap gap-x-4">
              <a href={REDES.facebook} target="_blank" rel="noreferrer">
                Facebook
              </a>
              <a href={REDES.instagram} target="_blank" rel="noreferrer">
                Instagram
              </a>
              <a href={REDES.mapa} target="_blank" rel="noreferrer">
                Cómo llegar
              </a>
            </li>
          </ColumnaPie>
        </div>
        <div className={esPersonal ? '' : 'border-t border-white/15'}>
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-5 text-xs text-white/75 sm:px-6">
            <span>
              © {new Date().getFullYear()} {negocio?.razonSocial || negocio?.nombre || 'Pastel de Choclo y Humitas Nora'}
              {negocio?.ruc && ` · RUC ${negocio.ruc}`} · Precios incluyen IGV
            </span>
            <Link to="/libro-reclamaciones" className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/70 px-4 py-2 font-medium tracking-[0.06em] text-white uppercase transition-colors hover:bg-white hover:text-ink">
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5v-15Z" strokeLinejoin="round" />
                <path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5" strokeLinejoin="round" />
                <path d="M8 7h8M8 10.5h6" strokeLinecap="round" />
              </svg>
              Libro de Reclamaciones
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
