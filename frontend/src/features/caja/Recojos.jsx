import { useCallback, useEffect, useRef, useState } from 'react';
import { useOutletContext } from 'react-router';
import { api, mensajeError, soles } from '../../lib/api';
import { obtenerSocket } from '../../lib/socket';
import { textoCorte } from '../../context/CarritoContext';
import { Aviso, Boton, Insignia, Tarjeta, claseInput } from '../../components/ui';
import { useImpresion } from '../../components/Impresion';
import { TicketComprobante } from '../../components/Tickets';

const ESTADOS = {
  CONFIRMADO: { texto: 'En preparación', color: 'ambar' },
  LISTO: { texto: 'Listo', color: 'verde' },
  ENTREGADO: { texto: 'Entregado', color: 'stone' },
};
const hora = (f) => new Intl.DateTimeFormat('es-PE', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Lima' }).format(new Date(f));

// Lector de QR con la cámara (BarcodeDetector de Chrome/Edge); en otros navegadores se escribe el código
function LectorQr({ onLeido, onCerrar }) {
  const video = useRef(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let flujo;
    let activo = true;
    (async () => {
      try {
        const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
        flujo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        video.current.srcObject = flujo;
        await video.current.play();
        while (activo) {
          const [codigo] = await detector.detect(video.current);
          if (codigo?.rawValue) {
            onLeido(codigo.rawValue.trim().toUpperCase());
            return;
          }
          await new Promise((r) => setTimeout(r, 250));
        }
      } catch {
        setError('No se pudo usar la cámara. Escribe el código.');
      }
    })();
    return () => {
      activo = false;
      flujo?.getTracks().forEach((t) => t.stop());
    };
  }, [onLeido]);

  return (
    <div className="rounded-none border border-stone-300 bg-black p-2">
      <video ref={video} className="mx-auto max-h-64 rounded" muted playsInline aria-label="Cámara para leer el QR" />
      {error && <p className="p-2 text-sm text-red-300">{error}</p>}
      <Boton tamano="sm" className="mt-2 w-full" onClick={onCerrar}>
        Cerrar cámara
      </Boton>
    </div>
  );
}

// CU10: entregar pedidos anticipados validando el código de recojo
export default function Recojos() {
  const { negocio } = useOutletContext();
  const [lista, setLista] = useState([]);
  const [codigo, setCodigo] = useState('');
  const [pedido, setPedido] = useState(null);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [escaneando, setEscaneando] = useState(false);
  const { imprimir, zona } = useImpresion();
  const hayLector = typeof window !== 'undefined' && 'BarcodeDetector' in window;

  const cargar = useCallback(() => {
    api.get('/caja/recojos').then(({ data }) => setLista(data));
  }, []);

  useEffect(() => {
    cargar();
    const socket = obtenerSocket();
    ['pedido:listo', 'pedido:web', 'caja:actualizada'].forEach((e) => socket.on(e, cargar));
    return () => ['pedido:listo', 'pedido:web', 'caja:actualizada'].forEach((e) => socket.off(e, cargar));
  }, [cargar]);

  const buscar = useCallback(async (valor) => {
    setError('');
    setAviso('');
    setPedido(null);
    try {
      const { data } = await api.get(`/caja/recojos/${encodeURIComponent(valor)}`);
      setPedido(data);
    } catch (e) {
      setError(mensajeError(e));
    }
  }, []);

  const alLeer = useCallback(
    (valor) => {
      setEscaneando(false);
      setCodigo(valor);
      buscar(valor);
    },
    [buscar],
  );

  async function entregar(forzar = false) {
    setError('');
    try {
      const { data } = await api.post(`/caja/recojos/${pedido.codigoRecojo}/entregar`, { forzar });
      setPedido(data);
      setAviso(`Pedido de ${data.cliente?.nombres} entregado`);
      setCodigo('');
      cargar();
      if (data.comprobante) {
        imprimir(
          <TicketComprobante
            comprobante={data.comprobante}
            pago={{ metodo: 'PASARELA', monto: data.total }}
            detalle={data.items.map((i) => ({ nombre: i.nombre, cantidad: i.cantidad, subtotal: i.precioUnitario * i.cantidad }))}
            referencia={`Pedido web ${data.codigo} · ${data.cliente?.nombres ?? ''}`}
            negocio={negocio}
          />,
        );
      }
    } catch (e) {
      setError(mensajeError(e));
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
      {zona}
      <section className="space-y-3">
        <h1 className="text-2xl">Entregar pedido web</h1>
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!/^[A-Z0-9]{6}$/.test(codigo)) return setError('El código de recojo tiene 6 letras o números');
            buscar(codigo);
          }}
        >
          <input
            value={codigo}
            onChange={(e) => setCodigo(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
            placeholder="ABC234"
            className={`${claseInput} w-52! text-center font-mono text-2xl tracking-[0.3em]`}
            aria-label="Código de recojo"
            autoFocus
          />
          <Boton variante="primario" tamano="lg">
            Buscar
          </Boton>
          {hayLector && (
            <Boton type="button" tamano="lg" onClick={() => setEscaneando((v) => !v)}>
              Escanear QR
            </Boton>
          )}
        </form>
        {escaneando && <LectorQr onLeido={alLeer} onCerrar={() => setEscaneando(false)} />}
        {error && <Aviso tipo="error">{error}</Aviso>}
        {aviso && <Aviso tipo="exito">{aviso}</Aviso>}

        {pedido && (
          <Tarjeta>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-xl font-semibold">{pedido.cliente?.nombres}</p>
                <p className="text-sm text-stone-600">
                  {pedido.codigo} · recojo {hora(pedido.fechaRecojo)} · {soles(pedido.total)} pagado en línea
                </p>
              </div>
              <Insignia color={ESTADOS[pedido.estado].color}>{ESTADOS[pedido.estado].texto}</Insignia>
            </div>
            <ul className="mt-3 divide-y divide-stone-100">
              {pedido.items.map((i) => (
                <li key={i.id} className="py-1.5">
                  <span className="text-lg font-semibold">{i.cantidad}</span> {i.nombre}
                  {i.corte && <span className="text-ink"> · corte {textoCorte(i.corte).toLowerCase()}</span>}
                </li>
              ))}
            </ul>
            {pedido.nota && <p className="mt-2 text-sm text-stone-600">Nota: {pedido.nota}</p>}
            <p className="mt-2 text-sm text-stone-600">
              Comprobante:{' '}
              {pedido.datosComprobante?.tipo === 'FACTURA'
                ? `Factura · RUC ${pedido.datosComprobante.ruc} · ${pedido.datosComprobante.razonSocial}`
                : `Boleta${pedido.datosComprobante?.docNumero ? ` · DNI ${pedido.datosComprobante.docNumero}` : ''}`}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {pedido.estado === 'LISTO' && (
                <Boton variante="primario" tamano="lg" onClick={() => entregar(false)}>
                  Entregar e imprimir
                </Boton>
              )}
              {pedido.estado === 'CONFIRMADO' && (
                <>
                  <p className="w-full text-sm text-amber-800">Cocina aún no lo marcó como listo.</p>
                  <Boton tamano="lg" onClick={() => entregar(true)}>
                    Ya está listo: entregar igual
                  </Boton>
                </>
              )}
            </div>
          </Tarjeta>
        )}
      </section>

      <aside>
        <Tarjeta className="p-0 sm:p-0">
          <h2 className="px-4 pt-4 text-lg">Recojos de hoy</h2>
          {lista.length === 0 ? (
            <p className="p-4 text-sm text-stone-500">No hay pedidos web para hoy.</p>
          ) : (
            <ul className="mt-2 divide-y divide-stone-100">
              {lista.map((p) => (
                <li key={p.codigo} className="flex items-center gap-2 px-4 py-2 text-sm">
                  <span className="w-20 font-semibold whitespace-nowrap">{hora(p.fechaRecojo)}</span>
                  <span className="flex-1 truncate">{p.cliente?.nombres}</span>
                  <Insignia color={ESTADOS[p.estado].color}>{ESTADOS[p.estado].texto}</Insignia>
                </li>
              ))}
            </ul>
          )}
        </Tarjeta>
      </aside>
    </div>
  );
}
