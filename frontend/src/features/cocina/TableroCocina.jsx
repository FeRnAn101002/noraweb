import { useCallback, useEffect, useRef, useState } from 'react';
import { api, mensajeError } from '../../lib/api';
import { obtenerSocket } from '../../lib/socket';
import { activarSonido, minutosDesde, sonar, sonidoActivo } from '../../lib/avisos';
import { textoCorte } from '../../context/CarritoContext';
import { Aviso, Boton } from '../../components/ui';
import { TicketComanda } from '../../components/Tickets';
import { useImpresion } from '../../components/Impresion';

const COLUMNAS = [
  { estado: 'NUEVA', titulo: 'Nuevas', borde: 'border-amber-400' },
  { estado: 'EN_PREPARACION', titulo: 'En preparación', borde: 'border-sky-400' },
  { estado: 'LISTA', titulo: 'Listas', borde: 'border-emerald-500' },
];
const MINUTOS_ALERTA = 15;
const CLAVE_AUTOIMPRESION = 'noraweb.cocina.autoimpresion';

const hora = (f) => new Intl.DateTimeFormat('es-PE', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Lima' }).format(new Date(f));
const origen = (c) => (c.canal === 'WEB' ? `Web · ${c.cliente ?? c.pedido}` : c.canal === 'MOSTRADOR' ? 'Para llevar' : `Mesa ${c.mesas.join('+')}`);

function leerAutoimpresion() {
  try {
    return localStorage.getItem(CLAVE_AUTOIMPRESION) === '1';
  } catch {
    return false;
  }
}

function Tarjeta({ comanda, onEstado, onImprimir }) {
  const minutos = minutosDesde(comanda.createdAt);
  const atrasada = comanda.estado !== 'LISTA' && comanda.canal !== 'WEB' && minutos >= MINUTOS_ALERTA;
  const programada = comanda.canal === 'WEB' && new Date(comanda.horaObjetivo) > new Date();

  return (
    <article className={`rounded-none border-2 bg-white p-3 ${atrasada ? 'border-red-500' : 'border-stone-200'}`}>
      <header className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs text-stone-500">#{comanda.numero}</p>
          <p className="text-lg leading-tight font-bold">{origen(comanda)}</p>
          {comanda.mozo && <p className="text-xs text-stone-500">{comanda.mozo.nombres}</p>}
        </div>
        <div className="text-right text-sm">
          {comanda.canal === 'WEB' ? (
            <p className={`font-semibold ${programada ? 'text-violet-700' : 'text-red-700'}`}>Recojo {hora(comanda.fechaRecojo)}</p>
          ) : (
            <p className={atrasada ? 'font-bold text-red-700' : 'text-stone-600'}>{minutos} min</p>
          )}
          {comanda.impresaAt && <p className="text-xs text-stone-400">impresa</p>}
        </div>
      </header>

      <ul className="mt-2 space-y-1.5">
        {comanda.items.map((i) => (
          <li key={i.id} className={i.anulado ? 'text-stone-400 line-through' : ''}>
            <span className="text-lg font-bold">{i.cantidad}</span> <span className="font-medium">{i.nombre}</span>
            {i.corte && (
              <span className="ml-1 rounded bg-maiz-soft px-1.5 py-0.5 text-xs font-bold text-ink uppercase">{textoCorte(i.corte)}</span>
            )}
            {i.nota && <span className="block text-sm text-red-700">“{i.nota}”</span>}
            {i.anulado && <span className="ml-1 text-xs font-medium text-red-600 no-underline">ANULADO</span>}
          </li>
        ))}
      </ul>
      {comanda.nota && <p className="mt-1 text-sm text-stone-600">Pedido: {comanda.nota}</p>}

      <footer className="mt-3 flex flex-wrap gap-2">
        {comanda.estado === 'NUEVA' && (
          <Boton variante="primario" tamano="lg" className="flex-1" onClick={() => onEstado(comanda, 'EN_PREPARACION')}>
            Empezar
          </Boton>
        )}
        {comanda.estado === 'EN_PREPARACION' && (
          <Boton variante="primario" tamano="lg" className="flex-1 !bg-emerald-600 hover:!bg-emerald-700" onClick={() => onEstado(comanda, 'LISTA')}>
            Lista
          </Boton>
        )}
        {comanda.estado !== 'NUEVA' && (
          <Boton tamano="lg" variante="fantasma" onClick={() => onEstado(comanda, comanda.estado === 'LISTA' ? 'EN_PREPARACION' : 'NUEVA')} aria-label="Volver al paso anterior">
            ↶
          </Boton>
        )}
        <Boton tamano="lg" onClick={() => onImprimir(comanda)} aria-label={`Imprimir comanda ${comanda.numero}`}>
          Imprimir
        </Boton>
      </footer>
      {comanda.estado === 'LISTA' && (
        <p className="mt-2 text-xs text-emerald-700">{comanda.canal === 'WEB' ? 'Esperando que el cliente recoja en caja' : 'Avisado al mozo'}</p>
      )}
    </article>
  );
}

// CU11: tablero de comandas en tiempo real con aviso sonoro e impresión
export default function TableroCocina() {
  const [comandas, setComandas] = useState(null);
  const [error, setError] = useState('');
  const [sonido, setSonido] = useState(sonidoActivo());
  const [autoimpresion, setAutoimpresion] = useState(leerAutoimpresion);
  const { imprimir: imprimirTicket, zona } = useImpresion();
  const [, setReloj] = useState(0);
  const conocidas = useRef(null);

  const imprimir = useCallback(
    (comanda) => {
      imprimirTicket(<TicketComanda comanda={comanda} />);
      api.post(`/cocina/comandas/${comanda.id}/impresa`).catch(() => {});
    },
    [imprimirTicket],
  );

  const cargar = useCallback(() => {
    api
      .get('/cocina/comandas')
      .then(({ data }) => {
        const ids = new Set(data.map((c) => c.id));
        if (conocidas.current) {
          const nuevas = data.filter((c) => !conocidas.current.has(c.id) && c.estado === 'NUEVA');
          if (nuevas.length) {
            sonar({ veces: 3, frecuencia: 660 });
            if (leerAutoimpresion()) imprimir(nuevas[0]);
          }
        }
        conocidas.current = ids;
        setComandas(data);
        setError('');
      })
      .catch((e) => setError(mensajeError(e)));
  }, [imprimir]);

  useEffect(() => {
    cargar();
    const socket = obtenerSocket();
    const eventos = ['comanda:nueva', 'comanda:actualizada', 'comanda:anulada', 'connect'];
    eventos.forEach((e) => socket.on(e, cargar));
    const reloj = setInterval(() => setReloj((r) => r + 1), 30_000);
    return () => {
      eventos.forEach((e) => socket.off(e, cargar));
      clearInterval(reloj);
    };
  }, [cargar]);

  async function cambiarEstado(comanda, estado) {
    setComandas((lista) => lista.map((c) => (c.id === comanda.id ? { ...c, estado } : c))); // respuesta inmediata en pantalla
    try {
      await api.patch(`/cocina/comandas/${comanda.id}/estado`, { estado });
    } catch (e) {
      setError(mensajeError(e));
    }
    cargar();
  }

  function alternarAutoimpresion() {
    const valor = !autoimpresion;
    setAutoimpresion(valor);
    try {
      localStorage.setItem(CLAVE_AUTOIMPRESION, valor ? '1' : '0');
    } catch {
      /* almacenamiento no disponible */
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <h1 className="text-4xl">Comandas</h1>
        <div className="flex flex-wrap gap-2">
          {!sonido && (
            <Boton variante="primario" tamano="sm" onClick={() => setSonido(activarSonido())}>
              Activar sonido
            </Boton>
          )}
          <Boton tamano="sm" variante={autoimpresion ? 'primario' : 'secundario'} onClick={alternarAutoimpresion} aria-pressed={autoimpresion}>
            Imprimir automáticamente {autoimpresion ? '✓' : ''}
          </Boton>
        </div>
      </div>
      {autoimpresion && (
        <p className="text-xs text-stone-500 print:hidden">
          Para imprimir sin el cuadro de diálogo, abre Chrome con <code>--kiosk-printing</code> en este equipo.
        </p>
      )}
      {error && <Aviso tipo="error">{error}</Aviso>}
      {!comandas && !error && <p className="text-stone-500">Cargando comandas…</p>}

      {comandas && (
        <div className="grid gap-4 md:grid-cols-3 print:hidden">
          {COLUMNAS.map((col) => {
            const lista = comandas.filter((c) => c.estado === col.estado);
            return (
              <section key={col.estado} className={`min-h-40 rounded-none border-t-4 bg-mist p-3 ${col.borde}`}>
                <h2 className="mb-3 flex items-center justify-between text-lg">
                  {col.titulo}
                  <span className="rounded-full bg-white px-2 text-sm">{lista.length}</span>
                </h2>
                <div className="space-y-3">
                  {lista.map((c) => (
                    <Tarjeta key={c.id} comanda={c} onEstado={cambiarEstado} onImprimir={imprimir} />
                  ))}
                  {lista.length === 0 && <p className="text-sm text-stone-500">Sin comandas</p>}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {zona}
    </div>
  );
}
