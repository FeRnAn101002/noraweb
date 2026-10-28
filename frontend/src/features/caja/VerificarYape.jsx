import { useCallback, useEffect, useState } from 'react';
import { api, mensajeError, soles } from '../../lib/api';
import { fechaHoraLima } from '../../lib/fechas';
import { obtenerSocket } from '../../lib/socket';
import { activarSonido, minutosDesde, sonar, vibrar } from '../../lib/avisos';
import { Aviso, Boton, Tarjeta, claseInput } from '../../components/ui';

const MOTIVOS = ['No aparece el pago en Yape', 'El monto no coincide', 'El número de operación no coincide'];

function TarjetaYape({ pago, onRevisado }) {
  const [rechazando, setRechazando] = useState(false);
  const [motivo, setMotivo] = useState(MOTIVOS[0]);
  const [otro, setOtro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');
  const espera = minutosDesde(pago.reportadoAt);

  async function revisar(accion) {
    setEnviando(true);
    setError('');
    try {
      const cuerpo = accion === 'rechazar' ? { motivo: motivo === 'otro' ? otro : motivo } : undefined;
      await api.post(`/pagos/yape/${pago.codigo}/${accion}`, cuerpo);
      onRevisado(accion === 'confirmar' ? `Pago de ${pago.codigo} confirmado. El pedido pasó a cocina.` : `Pago de ${pago.codigo} rechazado. El cliente ya fue avisado.`);
    } catch (err) {
      setError(mensajeError(err));
      setEnviando(false);
    }
  }

  return (
    <Tarjeta className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="font-mono text-sm text-stone-600">{pago.codigo}</p>
        <p className={`text-sm ${espera >= 10 ? 'font-medium text-red-700' : 'text-stone-500'}`}>
          {espera === 0 ? 'Recién reportado' : `Espera hace ${espera} min`}
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <p className="text-xs text-stone-500">Monto a buscar</p>
          <p className="text-3xl font-semibold">{soles(pago.total)}</p>
        </div>
        <div>
          <p className="text-xs text-stone-500">N.° de operación</p>
          <p className="font-mono text-xl font-semibold tracking-wide">{pago.operacion}</p>
        </div>
        <div>
          <p className="text-xs text-stone-500">Pagó desde la cuenta de</p>
          <p className="text-lg font-medium">{pago.pagador}</p>
        </div>
      </div>

      <p className="text-sm text-stone-600">
        Cliente: {pago.cliente?.nombres}
        {pago.cliente?.celular && ` · ${pago.cliente.celular}`} · Recojo {fechaHoraLima(pago.fechaRecojo)}
        <br />
        {pago.items.map((i) => `${i.cantidad} × ${i.nombre}`).join(', ')}
      </p>

      {error && <Aviso tipo="error">{error}</Aviso>}

      {!rechazando ? (
        <div className="flex flex-wrap gap-2">
          <Boton variante="primario" disabled={enviando} onClick={() => revisar('confirmar')}>
            Sí llegó, confirmar
          </Boton>
          <Boton disabled={enviando} onClick={() => setRechazando(true)}>
            No llegó
          </Boton>
        </div>
      ) : (
        <div className="space-y-2 rounded-sm bg-mist p-3">
          <label className="block text-sm font-medium" htmlFor={`motivo-${pago.codigo}`}>
            ¿Por qué no se confirma?
          </label>
          <select id={`motivo-${pago.codigo}`} value={motivo} onChange={(e) => setMotivo(e.target.value)} className={claseInput}>
            {MOTIVOS.map((m) => (
              <option key={m}>{m}</option>
            ))}
            <option value="otro">Otro motivo…</option>
          </select>
          {motivo === 'otro' && (
            <input value={otro} maxLength={160} onChange={(e) => setOtro(e.target.value)} placeholder="Escribe el motivo" className={claseInput} aria-label="Otro motivo" />
          )}
          <p className="text-xs text-stone-600">El cliente verá el motivo y tendrá unos minutos para corregir el número de operación.</p>
          <div className="flex flex-wrap gap-2">
            <Boton variante="peligro" disabled={enviando || (motivo === 'otro' && otro.trim().length < 3)} onClick={() => revisar('rechazar')}>
              Rechazar pago
            </Boton>
            <Boton variante="fantasma" disabled={enviando} onClick={() => setRechazando(false)}>
              Volver
            </Boton>
          </div>
        </div>
      )}
    </Tarjeta>
  );
}

// Pagos Yape de pedidos web que esperan revisión: se comparan con la app de Yape del negocio
export default function VerificarYape() {
  const [pagos, setPagos] = useState(null);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [, setReloj] = useState(0);

  const cargar = useCallback(() => {
    api
      .get('/pagos/yape/pendientes')
      .then(({ data }) => {
        setPagos(data);
        setError('');
      })
      .catch((e) => setError(mensajeError(e)));
  }, []);

  useEffect(() => {
    cargar();
    const socket = obtenerSocket();
    const alReportar = () => {
      sonar({ veces: 3, frecuencia: 990 });
      vibrar();
      cargar();
    };
    socket.on('yape:reportado', alReportar);
    socket.on('yape:revisado', cargar);
    socket.on('connect', cargar);
    const id = setInterval(() => setReloj((n) => n + 1), 30000); // refresca los minutos de espera
    window.addEventListener('pointerdown', activarSonido, { once: true });
    return () => {
      socket.off('yape:reportado', alReportar);
      socket.off('yape:revisado', cargar);
      socket.off('connect', cargar);
      clearInterval(id);
      window.removeEventListener('pointerdown', activarSonido);
    };
  }, [cargar]);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-4xl">Pagos Yape por verificar</h1>
        <p className="text-sm text-stone-600">
          Abre la app de Yape del negocio, busca el pago por monto y número de operación, y confirma solo si lo ves ahí. No confíes en capturas
          de pantalla.
        </p>
      </div>
      {error && <Aviso tipo="error">{error}</Aviso>}
      {aviso && <Aviso tipo="exito">{aviso}</Aviso>}
      {pagos === null ? (
        <p className="text-stone-500">Cargando…</p>
      ) : pagos.length === 0 ? (
        <Tarjeta className="text-center text-stone-600">No hay pagos por verificar. Te avisaremos con un sonido cuando llegue uno.</Tarjeta>
      ) : (
        pagos.map((p) => (
          <TarjetaYape
            key={p.codigo}
            pago={p}
            onRevisado={(texto) => {
              setAviso(texto);
              cargar();
            }}
          />
        ))
      )}
    </div>
  );
}
