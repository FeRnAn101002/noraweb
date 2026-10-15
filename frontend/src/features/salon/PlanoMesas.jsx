import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { api, mensajeError, soles } from '../../lib/api';
import { obtenerSocket } from '../../lib/socket';
import { minutosDesde } from '../../lib/avisos';
import { useAuth } from '../../context/AuthContext';
import { Aviso, Boton } from '../../components/ui';
import AvisosSalon from './AvisosSalon';

const ESTILOS = {
  LIBRE: { tarjeta: 'border-stone-300 bg-white', texto: 'Libre', etiqueta: 'text-stone-500' },
  OCUPADA: { tarjeta: 'border-amber-300 bg-amber-50', texto: 'Ocupada', etiqueta: 'text-amber-800' },
  PLATOS_LISTOS: { tarjeta: 'border-emerald-500 bg-emerald-50 ring-2 ring-emerald-400 animate-pulse', texto: 'Platos listos', etiqueta: 'text-emerald-800' },
  CUENTA: { tarjeta: 'border-violet-300 bg-violet-50', texto: 'Pidió la cuenta', etiqueta: 'text-violet-800' },
};

// CU07: plano de mesas por estado. Tocar una mesa libre la abre; con "Unir mesas" se eligen varias.
export default function PlanoMesas() {
  const navigate = useNavigate();
  const { usuario } = useAuth();
  const [mesas, setMesas] = useState(null);
  const [soloMias, setSoloMias] = useState(false);
  const [uniendo, setUniendo] = useState(false);
  const [seleccion, setSeleccion] = useState([]);
  const [error, setError] = useState('');
  const [, setReloj] = useState(0);

  const cargar = useCallback(() => {
    api
      .get('/salon/mesas')
      .then(({ data }) => {
        setMesas(data);
        setError('');
      })
      .catch((e) => setError(mensajeError(e)));
  }, []);

  useEffect(() => {
    cargar();
    const socket = obtenerSocket();
    socket.on('mesa:actualizada', cargar);
    socket.on('comanda:lista', cargar);
    socket.on('connect', cargar);
    const reloj = setInterval(() => setReloj((r) => r + 1), 60_000); // refresca los minutos ocupada
    return () => {
      socket.off('mesa:actualizada', cargar);
      socket.off('comanda:lista', cargar);
      socket.off('connect', cargar);
      clearInterval(reloj);
    };
  }, [cargar]);

  async function abrir(mesaIds) {
    setError('');
    try {
      const { data } = await api.post('/salon/pedidos', { mesaIds });
      navigate(`/mozo/pedido/${data.codigo}`);
    } catch (e) {
      setError(mensajeError(e));
      cargar();
    }
  }

  function tocar(mesa) {
    if (mesa.estado !== 'LIBRE') return navigate(`/mozo/pedido/${mesa.pedido.codigo}`);
    if (!uniendo) return abrir([mesa.id]);
    setSeleccion((s) => (s.includes(mesa.id) ? s.filter((id) => id !== mesa.id) : [...s, mesa.id]));
  }

  const visibles = (mesas ?? []).filter((m) => !soloMias || m.estado === 'LIBRE' || m.pedido?.mozo?.id === usuario?.id);
  const zonas = [...new Set(visibles.map((m) => m.zona ?? 'Salón'))];

  return (
    <div className="space-y-4">
      <AvisosSalon />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">Mesas</h1>
        <div className="flex flex-wrap gap-2">
          <Boton tamano="sm" variante={soloMias ? 'primario' : 'secundario'} onClick={() => setSoloMias((v) => !v)} aria-pressed={soloMias}>
            Mis mesas
          </Boton>
          <Boton
            tamano="sm"
            variante={uniendo ? 'primario' : 'secundario'}
            onClick={() => {
              setUniendo((v) => !v);
              setSeleccion([]);
            }}
            aria-pressed={uniendo}
          >
            {uniendo ? 'Cancelar unión' : 'Unir mesas'}
          </Boton>
        </div>
      </div>

      {uniendo && (
        <Aviso tipo="info">
          Toca las mesas libres que quieres juntar para un grupo grande ({seleccion.length} elegidas).
          {seleccion.length >= 2 && (
            <Boton variante="primario" tamano="sm" className="ml-3" onClick={() => abrir(seleccion)}>
              Abrir {seleccion.length} mesas juntas
            </Boton>
          )}
        </Aviso>
      )}
      {error && <Aviso tipo="error">{error}</Aviso>}
      {!mesas && !error && <p className="text-stone-500">Cargando mesas…</p>}

      {zonas.map((zona) => (
        <section key={zona}>
          <h2 className="mb-2 text-sm font-medium text-stone-600">{zona}</h2>
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
            {visibles
              .filter((m) => (m.zona ?? 'Salón') === zona)
              .map((m) => {
                const estilo = ESTILOS[m.estado];
                const elegida = seleccion.includes(m.id);
                const unida = m.pedido && m.pedido.mesas.length > 1;
                return (
                  <button
                    key={m.id}
                    onClick={() => tocar(m)}
                    disabled={uniendo && m.estado !== 'LIBRE'}
                    className={`flex min-h-28 flex-col rounded-xl border-2 p-3 text-left transition disabled:opacity-40 ${estilo.tarjeta} ${elegida ? 'outline-4 outline-choclo-500' : ''}`}
                    aria-label={`Mesa ${m.numero}, ${estilo.texto}`}
                  >
                    <span className="text-2xl font-bold">{m.numero}</span>
                    <span className={`text-xs font-medium ${estilo.etiqueta}`}>{estilo.texto}</span>
                    {m.pedido && (
                      <span className="mt-auto space-y-0.5 text-xs text-stone-600">
                        {unida && <span className="block">Unida: {m.pedido.mesas.join('+')}</span>}
                        <span className="block">
                          {m.pedido.mozo?.nombres.split(' ')[0]} · {minutosDesde(m.pedido.desde)} min
                        </span>
                        <span className="block font-semibold text-stone-800">{soles(m.pedido.total)}</span>
                      </span>
                    )}
                    {!m.pedido && <span className="mt-auto text-xs text-stone-400">{m.capacidad} personas</span>}
                  </button>
                );
              })}
          </div>
        </section>
      ))}
    </div>
  );
}
