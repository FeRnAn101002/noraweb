import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import QRCode from 'qrcode';
import { api, mensajeError, soles } from '../lib/api';
import { fechaHoraLima } from '../lib/fechas';
import { textoCorte } from '../context/CarritoContext';
import { Aviso, Boton, Insignia, Tarjeta } from '../components/ui';
import { ESTADOS } from './MisPedidos';

function CodigoRecojo({ codigo }) {
  const [qr, setQr] = useState('');
  useEffect(() => {
    QRCode.toDataURL(codigo, { width: 220, margin: 1 }).then(setQr, () => setQr(''));
  }, [codigo]);

  return (
    <div className="flex flex-col items-center gap-3 rounded-xl bg-choclo-50 p-5 text-center sm:flex-row sm:text-left">
      {qr && <img src={qr} alt={`Código QR de recojo ${codigo}`} className="h-36 w-36 rounded-lg bg-white p-1" />}
      <div>
        <p className="text-sm text-choclo-900">Código de recojo</p>
        <p className="font-mono text-4xl font-bold tracking-[0.3em] text-choclo-900">{codigo}</p>
        <p className="mt-1 text-sm text-choclo-900">Muéstralo en caja para recoger tu pedido sin hacer cola.</p>
      </div>
    </div>
  );
}

export default function PedidoDetalle() {
  const { codigo } = useParams();
  const location = useLocation();
  const [pedido, setPedido] = useState(null);
  const [error, setError] = useState('');
  const [confirmando, setConfirmando] = useState(false);
  const [aviso, setAviso] = useState(location.state?.recienPagado ? 'Pago aprobado. Te enviamos la confirmación por correo.' : '');

  useEffect(() => {
    api
      .get(`/pedidos/${codigo}`)
      .then(({ data }) => setPedido(data))
      .catch((e) => setError(mensajeError(e)));
  }, [codigo]);

  async function cancelar() {
    setError('');
    try {
      const { data } = await api.post(`/pedidos/${codigo}/cancelar`);
      setPedido(data);
      setConfirmando(false);
      setAviso(
        data.reembolsado
          ? 'Pedido cancelado. La devolución se procesa con tu medio de pago.'
          : data.pago?.estado === 'APROBADO'
            ? 'Pedido cancelado. Te contactaremos para la devolución.'
            : 'Pedido cancelado.',
      );
    } catch (err) {
      setError(mensajeError(err));
      setConfirmando(false);
    }
  }

  if (!pedido) return error ? <Aviso tipo="error">{error}</Aviso> : <p className="text-stone-500">Cargando pedido…</p>;
  const estado = ESTADOS[pedido.estado];

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">Pedido {pedido.codigo}</h1>
        <Insignia color={estado?.color}>{estado?.texto ?? pedido.estado}</Insignia>
      </div>

      {aviso && <Aviso tipo="exito">{aviso}</Aviso>}
      {error && <Aviso tipo="error">{error}</Aviso>}

      {pedido.codigoRecojo && <CodigoRecojo codigo={pedido.codigoRecojo} />}

      {pedido.estado === 'PENDIENTE_PAGO' && (
        <Aviso tipo="alerta">
          Este pedido aún no está pagado.{' '}
          <Link to={`/pagar/${pedido.codigo}`} className="font-medium underline">
            Ir a pagar
          </Link>
        </Aviso>
      )}
      {pedido.estado === 'CANCELADO' && pedido.motivoCancelacion && <Aviso tipo="info">{pedido.motivoCancelacion}</Aviso>}

      <Tarjeta>
        <p>
          <span className="text-stone-500">Recojo:</span> <strong>{fechaHoraLima(pedido.fechaRecojo)}</strong> · Pachía
        </p>
        <ul className="mt-3 divide-y divide-stone-100 text-sm">
          {pedido.items.map((i, n) => (
            <li key={n} className="flex justify-between gap-3 py-2">
              <span>
                {i.cantidad} × {i.nombre}
                {i.corte && <span className="text-stone-500"> · corte {textoCorte(i.corte).toLowerCase()}</span>}
                {i.nota && <span className="block text-stone-500">“{i.nota}”</span>}
              </span>
              <span className="whitespace-nowrap">{soles(i.subtotal)}</span>
            </li>
          ))}
        </ul>
        <div className="mt-2 flex justify-between border-t border-stone-200 pt-3 text-lg font-semibold">
          <span>Total (incluye IGV)</span>
          <span>{soles(pedido.total)}</span>
        </div>
        {pedido.datosComprobante && (
          <p className="mt-2 text-sm text-stone-500">
            Comprobante: {pedido.datosComprobante.tipo === 'FACTURA' ? `Factura a ${pedido.datosComprobante.razonSocial} (RUC ${pedido.datosComprobante.ruc})` : 'Boleta'}
          </p>
        )}
      </Tarjeta>

      {pedido.cancelable && pedido.estado !== 'PENDIENTE_PAGO' && (
        <Tarjeta>
          {!confirmando ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-stone-600">Puedes cancelar con devolución hasta 2 horas antes del recojo.</p>
              <Boton variante="peligro" onClick={() => setConfirmando(true)}>
                Cancelar pedido
              </Boton>
            </div>
          ) : (
            <div>
              <p className="font-medium">¿Seguro que quieres cancelar? Te devolveremos {soles(pedido.total)}.</p>
              <div className="mt-3 flex gap-2">
                <Boton variante="peligro" onClick={cancelar}>
                  Sí, cancelar
                </Boton>
                <Boton variante="fantasma" onClick={() => setConfirmando(false)}>
                  No, mantener
                </Boton>
              </div>
            </div>
          )}
        </Tarjeta>
      )}

      <div className="flex flex-wrap justify-between gap-2 text-sm">
        <Link to="/pedidos" className="text-choclo-700">
          ← Mis pedidos
        </Link>
        <Link to={`/libro-reclamaciones?pedido=${pedido.codigo}`} className="text-stone-500 hover:text-stone-800">
          ¿Algo salió mal? Libro de Reclamaciones
        </Link>
      </div>
    </div>
  );
}
