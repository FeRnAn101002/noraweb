import { Link, useNavigate } from 'react-router';
import { soles } from '../lib/api';
import { etiquetaDia } from '../lib/fechas';
import { claveItem, textoCorte, useCarrito } from '../context/CarritoContext';
import { Boton, Tarjeta } from '../components/ui';

// CU03: gestionar carrito de compras
export default function Carrito() {
  const carrito = useCarrito();
  const navigate = useNavigate();

  if (carrito.items.length === 0) {
    return (
      <div className="mx-auto max-w-md rounded-2xl border border-stone-200 bg-white p-8 text-center">
        <h1 className="text-xl font-semibold">Tu carrito está vacío</h1>
        <p className="mt-2 text-stone-600">Elige tus pasteles y humitas para recogerlos sin hacer cola.</p>
        <Link to="/" className="mt-4 inline-block rounded-lg bg-choclo-600 px-5 py-2.5 font-medium text-white hover:bg-choclo-700">
          Ver catálogo
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-baseline justify-between">
        <h1 className="text-2xl font-semibold">Tu carrito</h1>
        <p className="text-sm text-stone-600">
          Para: <strong>{etiquetaDia(carrito.fecha)}</strong> ·{' '}
          <Link to="/" className="text-choclo-700 underline">
            cambiar
          </Link>
        </p>
      </div>

      <Tarjeta className="p-0 sm:p-0">
        <ul className="divide-y divide-stone-100">
          {carrito.items.map((i) => {
            const clave = claveItem(i);
            return (
              <li key={clave} className="flex flex-wrap items-center gap-3 p-4">
                <div className="grid h-14 w-16 shrink-0 place-items-center overflow-hidden rounded-lg bg-choclo-100 text-choclo-600" aria-hidden="true">
                  {i.imagenUrl ? <img src={i.imagenUrl} alt="" className="h-full w-full object-cover" /> : i.nombre.charAt(0)}
                </div>
                <div className="min-w-40 flex-1">
                  <p className="font-medium">{i.nombre}</p>
                  <p className="text-sm text-stone-500">
                    {soles(i.precio)} c/u
                    {i.corte && ` · corte: ${textoCorte(i.corte).toLowerCase()}`}
                    {i.nota && ` · “${i.nota}”`}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <Boton className="w-10 px-0" onClick={() => carrito.cambiarCantidad(clave, i.cantidad - 1)} aria-label={`Quitar uno de ${i.nombre}`}>
                    −
                  </Boton>
                  <span className="w-8 text-center font-semibold">{i.cantidad}</span>
                  <Boton className="w-10 px-0" onClick={() => carrito.cambiarCantidad(clave, Math.min(50, i.cantidad + 1))} aria-label={`Agregar uno de ${i.nombre}`}>
                    +
                  </Boton>
                </div>
                <span className="w-20 text-right font-semibold">{soles(i.precio * i.cantidad)}</span>
                <Boton variante="fantasma" tamano="sm" onClick={() => carrito.quitar(clave)} aria-label={`Quitar ${i.nombre} del carrito`}>
                  Quitar
                </Boton>
              </li>
            );
          })}
        </ul>
        <div className="flex items-center justify-between border-t border-stone-200 p-4">
          <span className="text-stone-600">Total (incluye IGV)</span>
          <span className="text-2xl font-semibold text-choclo-900">{soles(carrito.total)}</span>
        </div>
      </Tarjeta>

      <p className="text-sm text-stone-500">La disponibilidad se confirma al pagar: separamos tus productos por 10 minutos mientras completas el pago.</p>
      <div className="flex flex-wrap gap-2">
        <Boton variante="primario" tamano="lg" onClick={() => navigate('/checkout')}>
          Elegir hora y pagar
        </Boton>
        <Boton tamano="lg" variante="fantasma" onClick={carrito.vaciar}>
          Vaciar carrito
        </Boton>
      </div>
    </div>
  );
}
