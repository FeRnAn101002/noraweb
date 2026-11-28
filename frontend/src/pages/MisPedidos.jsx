import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { api, mensajeError, soles } from '../lib/api';
import { fechaHoraLima } from '../lib/fechas';
import { Aviso, Insignia, Tarjeta } from '../components/ui';

export const ESTADOS = {
  SOLICITADO: { texto: 'Esperando aprobación', color: 'ambar' },
  PENDIENTE_PAGO: { texto: 'Pendiente de pago', color: 'ambar' },
  VERIFICANDO_PAGO: { texto: 'Verificando tu Yape', color: 'ambar' },
  CONFIRMADO: { texto: 'Pagado · en preparación', color: 'azul' },
  LISTO: { texto: 'Listo para recoger', color: 'verde' },
  ENTREGADO: { texto: 'Entregado', color: 'stone' },
  CANCELADO: { texto: 'Cancelado', color: 'rojo' },
};

// CU06: consultar estado e historial de pedidos
export default function MisPedidos() {
  const [pedidos, setPedidos] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/pedidos/mios')
      .then(({ data }) => setPedidos(data))
      .catch((e) => setError(mensajeError(e)));
  }, []);

  if (error) return <Aviso tipo="error">{error}</Aviso>;
  if (!pedidos) return <p className="text-stone-500">Cargando tus pedidos…</p>;

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-4xl">Mis pedidos</h1>
      {pedidos.length === 0 ? (
        <Tarjeta className="text-center">
          <p className="text-stone-600">Aún no tienes pedidos.</p>
          <Link to="/pedir" className="mt-2 inline-block font-medium text-ink">
            Hacer mi primer pedido
          </Link>
        </Tarjeta>
      ) : (
        <Tarjeta className="p-0 sm:p-0">
          <ul className="divide-y divide-stone-100">
            {pedidos.map((p) => (
              <li key={p.codigo}>
                <Link to={`/pedidos/${p.codigo}`} className="flex flex-wrap items-center gap-3 p-4 hover:bg-mist">
                  <div className="min-w-48 flex-1">
                    <p className="font-medium">{p.codigo}</p>
                    <p className="text-sm text-stone-500">Recojo: {fechaHoraLima(p.fechaRecojo)}</p>
                    <p className="text-sm text-stone-500">{p.items.map((i) => `${i.cantidad} ${i.nombre}`).join(', ')}</p>
                  </div>
                  <Insignia color={ESTADOS[p.estado]?.color}>{ESTADOS[p.estado]?.texto ?? p.estado}</Insignia>
                  <span className="w-20 text-right font-semibold">{soles(p.total)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Tarjeta>
      )}
    </div>
  );
}
