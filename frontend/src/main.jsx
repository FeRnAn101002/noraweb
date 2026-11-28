import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, Navigate, RouterProvider } from 'react-router';
import './index.css';
import { AuthProvider } from './context/AuthContext';
import Layout from './components/Layout';
import RutaProtegida from './components/RutaProtegida';
import Inicio from './pages/Inicio';
import Pedir from './pages/Pedir';
import Ingresar from './pages/Ingresar';
import CambiarClave from './pages/CambiarClave';
import Cocina from './pages/Cocina';
import EnConstruccion from './pages/EnConstruccion';
import AdminLayout from './features/admin/AdminLayout';
import ProductosAdmin from './features/admin/ProductosAdmin';
import PreventaAdmin from './features/admin/PreventaAdmin';
import UsuariosAdmin from './features/admin/UsuariosAdmin';
import StockDelDia from './features/stock/StockDelDia';
import { CarritoProvider } from './context/CarritoContext';
import Registro from './pages/Registro';
import Carrito from './pages/Carrito';
import Checkout from './pages/Checkout';
import Pagar from './pages/Pagar';
import MisPedidos from './pages/MisPedidos';
import PedidoDetalle from './pages/PedidoDetalle';
import LibroReclamaciones from './pages/LibroReclamaciones';
import { Privacidad, Terminos } from './pages/Legal';
import ReclamosAdmin from './features/admin/ReclamosAdmin';
import NegocioAdmin from './features/admin/NegocioAdmin';
import PlanoMesas from './features/salon/PlanoMesas';
import PedidoSalon from './features/salon/PedidoSalon';
import CajaLayout from './features/caja/CajaLayout';
import CobrarMesas from './features/caja/CobrarMesas';
import Mostrador from './features/caja/Mostrador';
import Recojos from './features/caja/Recojos';
import SesionCaja from './features/caja/SesionCaja';
import VerificarYape from './features/caja/VerificarYape';
import Solicitudes from './features/caja/Solicitudes';
import Reportes from './features/admin/Reportes';

const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { path: '/', element: <Inicio /> },
      { path: '/pedir', element: <Pedir /> },
      { path: '/ingresar', element: <Ingresar /> },
      { path: '/registro', element: <Registro /> },
      { path: '/carrito', element: <Carrito /> },
      {
        element: <RutaProtegida roles={['CLIENTE']} />,
        children: [
          { path: '/checkout', element: <Checkout /> },
          { path: '/pagar/:codigo', element: <Pagar /> },
          { path: '/pedidos', element: <MisPedidos /> },
          { path: '/pedidos/:codigo', element: <PedidoDetalle /> },
        ],
      },
      { path: '/libro-reclamaciones', element: <LibroReclamaciones /> },
      { path: '/terminos', element: <Terminos /> },
      { path: '/privacidad', element: <Privacidad /> },
      {
        element: <RutaProtegida roles={['MOZO', 'CAJERO']} />,
        children: [
          { path: '/mozo', element: <PlanoMesas /> },
          { path: '/mozo/pedido/:codigo', element: <PedidoSalon /> },
        ],
      },
      { path: '/cambiar-clave', element: <CambiarClave /> },
      {
        element: <RutaProtegida roles={['COCINA']} />,
        children: [{ path: '/cocina', element: <Cocina /> }],
      },
      {
        element: <RutaProtegida roles={['CAJERO']} />,
        children: [
          {
            path: '/caja',
            element: <CajaLayout />,
            children: [
              { index: true, element: <Navigate to="/caja/cobrar" replace /> },
              { path: 'cobrar', element: <CobrarMesas /> },
              { path: 'mostrador', element: <Mostrador /> },
              { path: 'recojos', element: <Recojos /> },
              { path: 'solicitudes', element: <Solicitudes /> },
              { path: 'yape', element: <VerificarYape /> },
              { path: 'sesion', element: <SesionCaja /> },
            ],
          },
        ],
      },
      {
        element: <RutaProtegida roles={[]} />,
        children: [
          {
            path: '/admin',
            element: <AdminLayout />,
            children: [
              { index: true, element: <Navigate to="/admin/reportes" replace /> },
              { path: 'productos', element: <ProductosAdmin /> },
              { path: 'stock', element: <StockDelDia modo="admin" /> },
              { path: 'preventa', element: <PreventaAdmin /> },
              { path: 'usuarios', element: <UsuariosAdmin /> },
              { path: 'yape', element: <VerificarYape /> },
              { path: 'solicitudes', element: <Solicitudes /> },
              { path: 'reclamos', element: <ReclamosAdmin /> },
              { path: 'negocio', element: <NegocioAdmin /> },
              { path: 'reportes', element: <Reportes /> },
            ],
          },
        ],
      },
      { path: '*', element: <EnConstruccion titulo="Página no encontrada" sprint="404" /> },
    ],
  },
]);

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <AuthProvider>
      <CarritoProvider>
        <RouterProvider router={router} />
      </CarritoProvider>
    </AuthProvider>
  </StrictMode>,
);
