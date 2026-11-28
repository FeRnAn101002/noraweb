import { NavLink, Outlet } from 'react-router';

const SECCIONES = [
  { to: '/admin/reportes', texto: 'Reportes' },
  { to: '/admin/productos', texto: 'Productos' },
  { to: '/admin/stock', texto: 'Stock del día' },
  { to: '/admin/preventa', texto: 'Preventa web' },
  { to: '/admin/solicitudes', texto: 'Solicitudes' },
  { to: '/admin/yape', texto: 'Pagos Yape' },
  { to: '/admin/usuarios', texto: 'Usuarios' },
  { to: '/admin/reclamos', texto: 'Reclamos' },
  { to: '/admin/negocio', texto: 'Negocio' },
];

export default function AdminLayout() {
  return (
    <div className="space-y-5">
      <nav className="-mx-1 flex gap-1 overflow-x-auto border-b border-stone-200 pb-px" aria-label="Secciones de administración">
        {SECCIONES.map((s) => (
          <NavLink
            key={s.to}
            to={s.to}
            className={({ isActive }) =>
              `-mb-px border-b-2 px-3 py-2 text-sm whitespace-nowrap ${
                isActive ? 'border-ink font-medium text-ink' : 'border-transparent text-stone-600 hover:text-stone-900'
              }`
            }
          >
            {s.texto}
          </NavLink>
        ))}
      </nav>
      <Outlet />
    </div>
  );
}
