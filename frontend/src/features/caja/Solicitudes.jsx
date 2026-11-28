import { useCallback, useEffect, useState } from 'react';
import { api, mensajeError, soles } from '../../lib/api';
import { fechaHoraLima } from '../../lib/fechas';
import { textoCorte } from '../../context/CarritoContext';
import { obtenerSocket } from '../../lib/socket';
import { activarSonido, minutosDesde, sonar, vibrar } from '../../lib/avisos';
import { Aviso, Boton, Tarjeta, claseInput } from '../../components/ui';

const MOTIVOS = ['No podemos producir esa cantidad para ese día', 'Ese día no atendemos', 'Ese horario de recojo no es posible'];

function TarjetaSolicitud({ solicitud, onRevisada }) {
  const [rechazando, setRechazando] = useState(false);
  const [motivo, setMotivo] = useState(MOTIVOS[0]);
  const [otro, setOtro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');

  async function revisar(accion) {
    setEnviando(true);
    setError('');
    try {
      const cuerpo = accion === 'rechazar' ? { motivo: motivo === 'otro' ? otro : motivo } : undefined;
      await api.post(`/solicitudes/${solicitud.codigo}/${accion}`, cuerpo);
      onRevisada(
        accion === 'aprobar'
          ? `Pedido ${solicitud.codigo} aprobado. El cliente ya puede pagarlo con Yape.`
          : `Solicitud ${solicitud.codigo} rechazada. El cliente ya fue avisado.`,
      );
    } catch (err) {
      setError(mensajeError(err));
      setEnviando(false);
    }
  }

  return (
    <Tarjeta className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="font-mono text-sm text-stone-600">{solicitud.codigo}</p>
        <p className="text-sm text-stone-500">Solicitado hace {minutosDesde(solicitud.solicitadoAt)} min</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
        <div>
          <p className="text-xs text-stone-500">Para recoger el</p>
          <p className="text-xl font-semibold">{fechaHoraLima(solicitud.fechaRecojo)}</p>
          <p className="mt-1 text-sm text-stone-600">
            {solicitud.cliente?.nombres}
            {solicitud.cliente?.celular && ` · ${solicitud.cliente.celular}`}
          </p>
        </div>
        <div className="sm:text-right">
          <p className="text-xs text-stone-500">Total</p>
          <p className="text-3xl font-semibold">{soles(solicitud.total)}</p>
        </div>
      </div>

      <ul className="divide-y divide-stone-100 rounded-sm bg-mist px-3 text-sm">
        {solicitud.items.map((i, n) => (
          <li key={n} className="py-2">
            <strong>{i.cantidad} ×</strong> {i.nombre}
            {i.corte && <span className="text-stone-500"> · corte {textoCorte(i.corte).toLowerCase()}</span>}
            {i.nota && <span className="block text-stone-500">“{i.nota}”</span>}
          </li>
        ))}
      </ul>
      {solicitud.nota && <p className="text-sm text-stone-600">Nota: “{solicitud.nota}”</p>}

      {error && <Aviso tipo="error">{error}</Aviso>}

      {!rechazando ? (
        <div className="flex flex-wrap gap-2">
          <Boton variante="primario" disabled={enviando} onClick={() => revisar('aprobar')}>
            Aprobar pedido
          </Boton>
          <Boton disabled={enviando} onClick={() => setRechazando(true)}>
            Rechazar
          </Boton>
        </div>
      ) : (
        <div className="space-y-2 rounded-sm bg-mist p-3">
          <label className="block text-sm font-medium" htmlFor={`motivo-${solicitud.codigo}`}>
            ¿Por qué no se puede aceptar?
          </label>
          <select id={`motivo-${solicitud.codigo}`} value={motivo} onChange={(e) => setMotivo(e.target.value)} className={claseInput}>
            {MOTIVOS.map((m) => (
              <option key={m}>{m}</option>
            ))}
            <option value="otro">Otro motivo…</option>
          </select>
          {motivo === 'otro' && (
            <input value={otro} maxLength={160} onChange={(e) => setOtro(e.target.value)} placeholder="Escribe el motivo" className={claseInput} aria-label="Otro motivo" />
          )}
          <p className="text-xs text-stone-600">El cliente verá el motivo. No se le cobró nada.</p>
          <div className="flex flex-wrap gap-2">
            <Boton variante="peligro" disabled={enviando || (motivo === 'otro' && otro.trim().length < 3)} onClick={() => revisar('rechazar')}>
              Rechazar solicitud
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

// RN04: pedidos para otros días que esperan la aprobación del negocio antes de cobrarse
export default function Solicitudes() {
  const [solicitudes, setSolicitudes] = useState(null);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [, setReloj] = useState(0);

  const cargar = useCallback(() => {
    api
      .get('/solicitudes')
      .then(({ data }) => {
        setSolicitudes(data);
        setError('');
      })
      .catch((e) => setError(mensajeError(e)));
  }, []);

  useEffect(() => {
    cargar();
    const socket = obtenerSocket();
    const alLlegar = () => {
      sonar({ veces: 2, frecuencia: 760 });
      vibrar();
      cargar();
    };
    socket.on('solicitud:nueva', alLlegar);
    socket.on('solicitud:revisada', cargar);
    socket.on('connect', cargar);
    const id = setInterval(() => setReloj((n) => n + 1), 30000); // refresca los minutos de espera
    window.addEventListener('pointerdown', activarSonido, { once: true });
    return () => {
      socket.off('solicitud:nueva', alLlegar);
      socket.off('solicitud:revisada', cargar);
      socket.off('connect', cargar);
      clearInterval(id);
      window.removeEventListener('pointerdown', activarSonido);
    };
  }, [cargar]);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-4xl">Solicitudes de pedido</h1>
        <p className="text-sm text-stone-600">
          Pedidos para otros días que esperan tu aprobación. Al aprobar, se separa lo pedido y el cliente tiene 2 horas para pagarlo con Yape.
        </p>
      </div>
      {error && <Aviso tipo="error">{error}</Aviso>}
      {aviso && <Aviso tipo="exito">{aviso}</Aviso>}
      {solicitudes === null ? (
        <p className="text-stone-500">Cargando…</p>
      ) : solicitudes.length === 0 ? (
        <Tarjeta className="text-center text-stone-600">No hay solicitudes por revisar. Te avisaremos con un sonido cuando llegue una.</Tarjeta>
      ) : (
        solicitudes.map((s) => (
          <TarjetaSolicitud
            key={s.codigo}
            solicitud={s}
            onRevisada={(texto) => {
              setAviso(texto);
              cargar();
            }}
          />
        ))
      )}
    </div>
  );
}
