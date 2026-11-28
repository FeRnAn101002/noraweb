import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { api, mensajeError, soles } from '../lib/api';
import { fechaHoraLima } from '../lib/fechas';
import { textoCorte } from '../context/CarritoContext';
import { Aviso, Boton, Tarjeta } from '../components/ui';
import FormularioIzipay from '../features/pagos/FormularioIzipay';
import PagoYape from '../features/pagos/PagoYape';

function useCuentaRegresiva(hasta) {
  const [restante, setRestante] = useState(() => (hasta ? new Date(hasta) - Date.now() : 0));
  useEffect(() => {
    if (!hasta) return undefined;
    const id = setInterval(() => setRestante(new Date(hasta) - Date.now()), 1000);
    return () => clearInterval(id);
  }, [hasta]);
  return Math.max(0, restante);
}

function SimuladorPago({ codigo, onResultado }) {
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');

  async function simular(aprobar) {
    setEnviando(true);
    setError('');
    try {
      const { data } = await api.post(`/pagos/simulador/${codigo}`, { aprobar });
      onResultado(data, aprobar);
    } catch (err) {
      setError(mensajeError(err));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="rounded-sm border border-dashed border-sky-300 bg-sky-50 p-4">
      <p className="font-medium text-sky-900">Modo de prueba: pasarela simulada</p>
      <p className="mt-1 text-sm text-sky-900">
        Aún no hay credenciales de Izipay configuradas. Simula el resultado para probar el flujo completo.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Boton variante="primario" disabled={enviando} onClick={() => simular(true)}>
          Simular pago aprobado
        </Boton>
        <Boton disabled={enviando} onClick={() => simular(false)}>
          Simular pago rechazado
        </Boton>
      </div>
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
    </div>
  );
}

// CU05: pagar en línea dentro de los 10 minutos de reserva
export default function Pagar() {
  const { codigo } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [pedido, setPedido] = useState(location.state?.pedido ?? null);
  const [sesion, setSesion] = useState(location.state?.pago ?? null);
  const [error, setError] = useState('');
  const [rechazado, setRechazado] = useState(false);
  const restante = useCuentaRegresiva(pedido?.reservaExpiraAt);

  const nuevaSesion = useCallback(async () => {
    setError('');
    setRechazado(false);
    try {
      const { data } = await api.post(`/pedidos/${codigo}/pago`);
      setPedido(data.pedido);
      setSesion(data.pago);
    } catch (err) {
      setError(mensajeError(err));
    }
  }, [codigo]);

  // Al recargar la página no hay sesión en memoria: se consulta el pedido y se abre una sesión nueva (una sola vez)
  const sinSesionInicial = !location.state?.pago;
  const cargado = useRef(false);
  useEffect(() => {
    if (!sinSesionInicial || cargado.current) return;
    cargado.current = true; // StrictMode ejecuta los efectos dos veces en desarrollo
    api
      .get(`/pedidos/${codigo}`)
      .then(({ data }) => {
        setPedido(data);
        if (data.estado !== 'PENDIENTE_PAGO') navigate(`/pedidos/${codigo}`, { replace: true });
        else nuevaSesion();
      })
      .catch((e) => setError(mensajeError(e)));
  }, [codigo, sinSesionInicial, navigate, nuevaSesion]);

  const alReportar = useCallback((detalle) => navigate(`/pedidos/${detalle.codigo}`, { replace: true }), [navigate]);
  const alPagar = useCallback((detalle) => navigate(`/pedidos/${detalle.codigo}`, { replace: true, state: { recienPagado: true } }), [navigate]);

  if (!pedido) return error ? <Aviso tipo="error">{error}</Aviso> : <p className="text-stone-500">Cargando…</p>;

  // La cuenta regresiva arranca en 0 hasta su primer tic: se confirma con la hora real de vencimiento
  const vencido = restante === 0 && pedido.estado === 'PENDIENTE_PAGO' && new Date(pedido.reservaExpiraAt) <= Date.now();
  const minutos = Math.floor(restante / 60000);
  const segundos = Math.floor((restante % 60000) / 1000);
  // Un pedido aprobado tiene horas para pagarse: se muestra "1 h 45 min"; la reserva normal, "9:59"
  const tiempo = minutos >= 60 ? `${Math.floor(minutos / 60)} h ${minutos % 60} min` : `${minutos}:${String(segundos).padStart(2, '0')}`;

  return (
    <div className="mx-auto grid max-w-4xl gap-5 lg:grid-cols-[1fr_320px]">
      <div className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h1 className="text-4xl">Pagar pedido {pedido.codigo}</h1>
          {!vencido && (
            <span className={`rounded-full px-3 py-1 text-sm font-medium ${restante < 120000 ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-900'}`} aria-live="polite">
              Separado por {tiempo}
            </span>
          )}
        </div>

        {vencido ? (
          <Aviso tipo="error">
            Se acabó el tiempo para pagar y liberamos los productos.{' '}
            <Link to="/pedir" className="font-medium underline">
              Vuelve a armar tu pedido
            </Link>
            .
          </Aviso>
        ) : (
          <Tarjeta>
            {rechazado && (
              <Aviso tipo="error" className="mb-4">
                Tu pago fue rechazado. Puedes intentarlo de nuevo con otra tarjeta o con Yape mientras dure el tiempo de separación.
                <div className="mt-2">
                  <Boton tamano="sm" onClick={nuevaSesion}>
                    Intentar de nuevo
                  </Boton>
                </div>
              </Aviso>
            )}
            {error && (
              <Aviso tipo="error" className="mb-4">
                {error}
              </Aviso>
            )}
            {!rechazado && sesion?.proveedor === 'simulador' && (
              <SimuladorPago
                codigo={pedido.codigo}
                onResultado={(detalle, aprobado) => (aprobado && detalle.estado === 'CONFIRMADO' ? alPagar(detalle) : setRechazado(true))}
              />
            )}
            {!rechazado && sesion?.proveedor === 'izipay' && <FormularioIzipay sesion={sesion} onPagado={alPagar} />}
            {sesion?.proveedor === 'yape' && (
              <PagoYape
                sesion={sesion}
                codigo={pedido.codigo}
                rechazo={pedido.pago?.metodo === 'YAPE' && pedido.pago.estado === 'RECHAZADO' ? pedido.pago.observacion : null}
                onReportado={alReportar}
              />
            )}
            {sesion?.proveedor === 'izipay' && (
              <p className="mt-4 text-xs text-stone-500">
                Los datos de tu tarjeta los procesa Izipay (certificado PCI DSS). Pastel de Choclo y Humitas Nora no los recibe ni los guarda.
              </p>
            )}
          </Tarjeta>
        )}
      </div>

      <aside>
        <Tarjeta>
          <h2 className="text-lg">Tu pedido</h2>
          <p className="text-sm text-stone-600">Recojo: {fechaHoraLima(pedido.fechaRecojo)}</p>
          <ul className="mt-3 space-y-1 text-sm">
            {pedido.items.map((i, n) => (
              <li key={n} className="flex justify-between gap-2">
                <span>
                  {i.cantidad} × {i.nombre}
                  {i.corte && <span className="text-stone-500"> ({textoCorte(i.corte).toLowerCase()})</span>}
                </span>
                <span>{soles(i.subtotal)}</span>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex justify-between border-t border-stone-200 pt-3 text-lg font-semibold">
            <span>Total</span>
            <span>{soles(pedido.total)}</span>
          </div>
        </Tarjeta>
      </aside>
    </div>
  );
}
