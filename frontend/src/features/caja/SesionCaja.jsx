import { useState } from 'react';
import { useOutletContext } from 'react-router';
import { api, mensajeError, soles } from '../../lib/api';
import { Aviso, Boton, Campo, Tarjeta, claseInput } from '../../components/ui';
import { useImpresion } from '../../components/Impresion';
import { TicketCierre } from '../../components/Tickets';

const c = (n) => Math.round(Number(n || 0) * 100);
const fechaHora = (f) => new Intl.DateTimeFormat('es-PE', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Lima' }).format(new Date(f));

function Metrica({ etiqueta, valor, detalle, destacada }) {
  return (
    <div className={`rounded-none p-4 ${destacada ? 'bg-stone-900 text-white' : 'bg-white ring-1 ring-stone-200'}`}>
      <p className={`text-sm ${destacada ? 'text-stone-300' : 'text-stone-500'}`}>{etiqueta}</p>
      <p className="text-2xl font-semibold">{valor}</p>
      {detalle && <p className={`text-xs ${destacada ? 'text-stone-300' : 'text-stone-500'}`}>{detalle}</p>}
    </div>
  );
}

// Apertura con fondo inicial, ingresos/egresos y cierre con arqueo
export default function SesionCaja() {
  const { sesion, recargarSesion, negocio } = useOutletContext();
  const [monto, setMonto] = useState('');
  const [mov, setMov] = useState({ tipo: 'EGRESO', monto: '', motivo: '' });
  const [contado, setContado] = useState('');
  const [observacion, setObservacion] = useState('');
  const [confirmando, setConfirmando] = useState(false);
  const [error, setError] = useState('');
  const [cierre, setCierre] = useState(null);
  const { imprimir, zona } = useImpresion();
  const abierta = sesion.abierta;

  async function ejecutar(peticion) {
    setError('');
    try {
      const { data } = await peticion();
      recargarSesion();
      return data;
    } catch (e) {
      setError(mensajeError(e));
      return null;
    }
  }

  if (!abierta) {
    const ultima = cierre ?? sesion.ultimaCerrada;
    return (
      <div className="mx-auto max-w-xl space-y-4">
        {zona}
        <h1 className="text-3xl">Abrir caja</h1>
        {error && <Aviso tipo="error">{error}</Aviso>}
        <Tarjeta>
          <form
            className="flex flex-wrap items-end gap-3"
            onSubmit={async (e) => {
              e.preventDefault();
              if (monto === '' || Number(monto) < 0) return setError('Indica el fondo inicial (puede ser 0)');
              if (await ejecutar(() => api.post('/caja/sesion', { montoInicial: c(monto) / 100 }))) {
                setMonto('');
                setCierre(null);
              }
            }}
          >
            <Campo etiqueta="Fondo inicial en efectivo (S/)">
              <input type="number" min="0" step="0.10" value={monto} onChange={(e) => setMonto(e.target.value)} className={`${claseInput} w-40!`} autoFocus />
            </Campo>
            <Boton variante="primario" tamano="lg">
              Abrir caja
            </Boton>
          </form>
        </Tarjeta>
        {ultima && (
          <Tarjeta>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-medium">Último cierre</p>
                <p className="text-sm text-stone-600">
                  {fechaHora(ultima.cerradaAt)} · {ultima.cajero?.nombres} · diferencia {soles(ultima.diferencia ?? 0)}
                </p>
              </div>
              {ultima.resumen && (
                <Boton tamano="sm" onClick={() => imprimir(<TicketCierre sesion={ultima} negocio={negocio} />)}>
                  Reimprimir cierre
                </Boton>
              )}
            </div>
          </Tarjeta>
        )}
      </div>
    );
  }

  const r = abierta.resumen;
  const diferencia = contado === '' ? null : (c(contado) - c(r.efectivoEsperado)) / 100;

  return (
    <div className="space-y-4">
      {zona}
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-3xl">Caja abierta</h1>
        <p className="text-sm text-stone-600">
          Desde {fechaHora(abierta.abiertaAt)} · {abierta.cajero.nombres}
        </p>
      </div>
      {error && <Aviso tipo="error">{error}</Aviso>}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Metrica etiqueta="Efectivo esperado en el cajón" valor={soles(r.efectivoEsperado)} detalle={`Fondo ${soles(abierta.montoInicial)} + ventas + ingresos − egresos`} destacada />
        <Metrica etiqueta="Efectivo" valor={soles(r.porMetodo.EFECTIVO.total)} detalle={`${r.porMetodo.EFECTIVO.cantidad} cobros`} />
        <Metrica etiqueta="Yape" valor={soles(r.porMetodo.YAPE.total)} detalle={`${r.porMetodo.YAPE.cantidad} cobros${r.yapeWeb?.cantidad ? ` · ${r.yapeWeb.cantidad} de pedidos web (${soles(r.yapeWeb.total)})` : ''}`} />
        <Metrica etiqueta="Tarjeta" valor={soles(r.porMetodo.TARJETA.total)} detalle={`${r.porMetodo.TARJETA.cantidad} cobros`} />
      </div>
      <p className="text-sm text-stone-600">
        Ventas web pagadas en línea durante la caja: {soles(r.web.total)} ({r.web.cantidad}). No entran al cajón.
      </p>

      <div className="grid gap-4 lg:grid-cols-2">
        <Tarjeta>
          <h2 className="text-lg">Ingresos y egresos</h2>
          <form
            className="mt-3 flex flex-wrap items-end gap-2"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!(Number(mov.monto) > 0)) return setError('Indica un monto mayor a 0');
              if (mov.motivo.trim().length < 3) return setError('Indica el motivo');
              if (await ejecutar(() => api.post('/caja/sesion/movimientos', { ...mov, monto: c(mov.monto) / 100 }))) setMov({ tipo: mov.tipo, monto: '', motivo: '' });
            }}
          >
            <select value={mov.tipo} onChange={(e) => setMov({ ...mov, tipo: e.target.value })} className={`${claseInput} w-32!`} aria-label="Tipo de movimiento">
              <option value="EGRESO">Egreso</option>
              <option value="INGRESO">Ingreso</option>
            </select>
            <input type="number" min="0" step="0.10" value={mov.monto} onChange={(e) => setMov({ ...mov, monto: e.target.value })} placeholder="S/" className={`${claseInput} w-24!`} aria-label="Monto" />
            <input value={mov.motivo} onChange={(e) => setMov({ ...mov, motivo: e.target.value })} placeholder="Compra de gas" className={`${claseInput} min-w-40 flex-1`} aria-label="Motivo" />
            <Boton>Registrar</Boton>
          </form>
          {r.movimientos.length > 0 && (
            <ul className="mt-3 divide-y divide-stone-100 text-sm">
              {r.movimientos.map((m) => (
                <li key={m.id} className="flex justify-between gap-2 py-1.5">
                  <span>
                    {fechaHora(m.createdAt).split(' ')[1]} · {m.motivo}
                  </span>
                  <span className={m.tipo === 'EGRESO' ? 'text-red-700' : 'text-emerald-700'}>
                    {m.tipo === 'EGRESO' ? '−' : '+'}
                    {soles(m.monto)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Tarjeta>

        <Tarjeta>
          <h2 className="text-lg">Cerrar caja (arqueo)</h2>
          <div className="mt-3 flex flex-wrap items-end gap-3">
            <Campo etiqueta="Efectivo contado (S/)">
              <input
                type="number"
                min="0"
                step="0.10"
                value={contado}
                onChange={(e) => {
                  setContado(e.target.value);
                  setConfirmando(false);
                }}
                className={`${claseInput} w-36!`}
              />
            </Campo>
            {diferencia != null && (
              <p className={`pb-2 text-lg font-semibold ${diferencia === 0 ? 'text-emerald-700' : 'text-red-700'}`}>
                {diferencia === 0 ? 'Cuadra' : diferencia > 0 ? `Sobra ${soles(diferencia)}` : `Falta ${soles(-diferencia)}`}
              </p>
            )}
          </div>
          {diferencia != null && diferencia !== 0 && (
            <Campo etiqueta="Observación (obligatoria si no cuadra)" className="mt-3">
              <input value={observacion} onChange={(e) => setObservacion(e.target.value)} className={claseInput} placeholder="Se dio vuelto de más a una mesa" />
            </Campo>
          )}
          {!confirmando ? (
            <Boton variante="primario" className="mt-3" disabled={contado === ''} onClick={() => setConfirmando(true)}>
              Cerrar caja
            </Boton>
          ) : (
            <div className="mt-3 rounded-sm bg-amber-50 p-3">
              <p className="text-sm font-medium text-amber-900">¿Cerrar la caja? Después no se podrá cobrar hasta abrirla de nuevo.</p>
              <div className="mt-2 flex gap-2">
                <Boton
                  variante="primario"
                  onClick={async () => {
                    const data = await ejecutar(() => api.post('/caja/sesion/cierre', { efectivoContado: c(contado) / 100, observacion: observacion.trim() || null }));
                    setConfirmando(false);
                    if (data) {
                      setCierre(data);
                      setContado('');
                      setObservacion('');
                      imprimir(<TicketCierre sesion={data} negocio={negocio} />);
                    }
                  }}
                >
                  Sí, cerrar e imprimir
                </Boton>
                <Boton variante="fantasma" onClick={() => setConfirmando(false)}>
                  Cancelar
                </Boton>
              </div>
            </div>
          )}
        </Tarjeta>
      </div>
    </div>
  );
}
