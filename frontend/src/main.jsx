import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router';
import './index.css';
import { AuthProvider } from './context/AuthContext';
import Layout from './components/Layout';
import RutaProtegida from './components/RutaProtegida';
import Catalogo from './pages/Catalogo';
import Ingresar from './pages/Ingresar';
import EnConstruccion from './pages/EnConstruccion';

const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { path: '/', element: <Catalogo /> },
      { path: '/ingresar', element: <Ingresar /> },
      {
        path: '/libro-reclamaciones',
        element: <EnConstruccion titulo="Libro de Reclamaciones" sprint="Sprint 2" puntos={['Formulario según D.S. 011-2011-PCM', 'Código de reclamo y copia por correo']} />,
      },
      { path: '/terminos', element: <EnConstruccion titulo="Términos y condiciones" sprint="Sprint 2" /> },
      { path: '/privacidad', element: <EnConstruccion titulo="Política de privacidad" sprint="Sprint 2" /> },
      {
        element: <RutaProtegida roles={['MOZO']} />,
        children: [
          { path: '/mozo', element: <EnConstruccion titulo="Salón" sprint="Sprint 3" puntos={['Plano de mesas por estado', 'Unir y liberar mesas', 'Pedido rápido con corte y notas', 'Aviso cuando cocina marca "Listo"']} /> },
        ],
      },
      {
        element: <RutaProtegida roles={['COCINA']} />,
        children: [
          { path: '/cocina', element: <EnConstruccion titulo="Cocina" sprint="Sprint 1 y 3" puntos={['Stock del día (Sprint 1)', 'Tablero de comandas: nuevas, en preparación, listas', 'Aviso sonoro e impresión de comanda']} /> },
        ],
      },
      {
        element: <RutaProtegida roles={['CAJERO']} />,
        children: [
          { path: '/caja', element: <EnConstruccion titulo="Caja" sprint="Sprint 4" puntos={['Apertura y cierre con arqueo', 'Cobro con división por ítems, partes iguales o monto', 'Venta de mostrador y entrega de pedidos web', 'Precuenta, nota de venta y comprobantes']} /> },
        ],
      },
      {
        element: <RutaProtegida roles={[]} />,
        children: [
          { path: '/admin', element: <EnConstruccion titulo="Administración" sprint="Sprint 1 y 4" puntos={['Productos, categorías y precios', 'Usuarios y roles', 'Cupos de preventa y configuración', 'Reportes y auditoría']} /> },
        ],
      },
      { path: '*', element: <EnConstruccion titulo="Página no encontrada" sprint="404" /> },
    ],
  },
]);

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>
  </StrictMode>,
);
