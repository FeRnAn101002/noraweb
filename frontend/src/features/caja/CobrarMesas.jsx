import { useCallback, useEffect, useMemo, useState } from 'react';
import { useOutletContext } from 'react-router';
import { api, mensajeError, soles } from '../../lib/api';
import { obtenerSocket } from '../../lib/socket';
import { minutosDesde } from '../../lib/avisos';
import { Aviso, Boton, Insignia, Tarjeta } from '../../components/ui';
import { useImpresion } from '../../components/Impresion';
import { TicketComprobante, TicketPrecuenta } from '../../components/Tickets';
import FormularioPago, { aPagoApi, erroresParte, parteNueva } from './FormularioPago';

const MODOS = [
  { valor: 'TODO', texto: 'Todo junto' },
  { valor: 'IGUALES', texto: 'Partes iguales' },
  { valor: 'ITEMS', texto: 'Por ítems' },
  { valor: 'MONTO', texto: 'Por monto' },
];
const c = (n) => Math.round(Number(n || 0) * 100);

// Reparte un monto en n partes; los céntimos que sobran van a la última
function partesIguales(total, n) {
  const centimos = c(total);
  const base = Math.floor(centimos / n);
  return Array.from({ length: n }, (_, i) => (i === n - 1 ? centimos - base * (n - 1) : base) / 100);
}

function Contador({ valor, max, onChange, etiqueta }) {
  return (
    <div className="flex items-center gap-1">
      <button type="button" className="grid h-10 w-10 place-items-center rounded-sm border border-steel hover:bg-mist active:bg-porcelain disabled:opacity-30" disabled={valor <= 0} onClick={() => onChange(valor - 1)} aria-label={`Quitar a ${etiqueta}`}>
        −
      </button>
      <span className="w-5 text-center font-semibold">{valor}</span>
      <button type="button" className="grid h-10 w-10 place-items-center rounded-sm border border-steel hover:bg-mist active:bg-porcelain disabled:opacity-30" disabled={max <= 0} onClick={() => onChange(valor + 1)} aria-label={`Sumar a ${etiqueta}`}>
        +
      </button>
    </div>
  );
}

// CU09: cobrar y dividir la cuenta de una mesa
function CobroCuenta({ codigo, negocio, cajaAbierta, onCerrada }) {
  const [cuenta, setCuenta] = useState(null);
  const [modo, setModo] = useState('TODO');
  const [personas, setPersonas] = useState(2);
  const [partes, setPartes] = useState([parteNueva()]);
  const [asignacion, setAsignacion] = useState({}); // itemId → [cantidad por persona]
  const [error, setError] = useState('');
  const [resultado, setResultado] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const { imprimir, zona } = useImpresion();

  const cargar = useCallback(() => api.get(`/caja/cuentas/${codigo}`).then(({ data }) => setCuenta(data)), [codigo]);
  useEffect(() => {
    cargar().catch((e) => setError(mensajeError(e)));
  }, [cargar]);

  // Recalcula los montos de las partes según el modo de división, conservando método y comprobante
  const montosPorItems = useMemo(() => {
    if (!cuenta) return [];
    return Array.from({ length: personas }, (_, p) =>
      cuenta.items.reduce((t, i) => t + c(i.precioUnitario) * (asignacion[i.id]?.[p] ?? 0), 0) / 100,
    );
  }, [cuenta, personas, asignacion]);

  useEffect(() => {
    if (!cuenta) return;
    setPartes((anteriores) => {
      const con = (montos, etiquetas) => montos.map((monto, i) => ({ ...(anteriores[i] ?? parteNueva()), monto, etiqueta: etiquetas?.[i] ?? null }));
      if (modo === 'TODO') return con([cuenta.saldo]);
      if (modo === 'IGUALES') return con(partesIguales(cuenta.saldo, personas), Array.from({ length: personas }, (_, i) => `Persona ${i + 1}`));
      if (modo === 'ITEMS') return con(montosPorItems, Array.from({ length: personas }, (_, i) => `Persona ${i + 1}`));
      return anteriores.length ? anteriores : con([cuenta.saldo]);
    });
  }, [cuenta, modo, personas, montosPorItems]);

  if (!cuenta) return error ? <Aviso tipo="error">{error}</Aviso> : <p className="text-stone-500">Cargando cuenta…</p>;

  const asignadas = (item) => (asignacion[item.id] ?? []).reduce((t, n) => t + n, 0);
  const sinAsignar = cuenta.items.reduce((t, i) => t + (i.pendientes - asignadas(i)) * c(i.precioUnitario), 0) / 100;
  const activas = partes.filter((p) => c(p.monto) > 0);
  const suma = activas.reduce((t, p) => t + c(p.monto), 0) / 100;

  function asignar(item, persona, cantidad) {
    setAsignacion((a) => {
      const fila = [...(a[item.id] ?? Array(personas).fill(0))];
      fila[persona] = cantidad;
      return { ...a, [item.id]: fila };
    });
  }

  function detalleParte(parte, indice) {
    if (modo === 'ITEMS') {
      return cuenta.items
        .filter((i) => (asignacion[i.id]?.[indice] ?? 0) > 0)
        .map((i) => ({ nombre: i.nombre, cantidad: asignacion[i.id][indice], subtotal: (c(i.precioUnitario) * asignacion[i.id][indice]) / 100 }));
    }
    if (activas.length === 1 && c(parte.monto) === c(cuenta.total)) return cuenta.items.map((i) => ({ nombre: i.nombre, cantidad: i.cantidad, subtotal: i.subtotal }));
    return [{ nombre: `Consumo mesa ${cuenta.mesas.join('+')}${parte.etiqueta ? ` (${parte.etiqueta})` : ''}`, subtotal: Number(parte.monto) }];
  }

  async function cobrar() {
    setError('');
    if (!activas.length) return setError('No hay montos para cobrar');
    const conError = activas.map(erroresParte).find(Boolean);
    if (conError) return setError(conError);
    if (c(suma) > c(cuenta.saldo)) return setError(`Los pagos suman ${soles(suma)} y el saldo es ${soles(cuenta.saldo)}`);

    const indices = partes.map((p, i) => i).filter((i) => c(partes[i].monto) > 0);
    const pagos = indices.map((i) => {
      const items =
        modo === 'ITEMS'
          ? cuenta.items.filter((it) => (asignacion[it.id]?.[i] ?? 0) > 0).map((it) => ({ pedidoItemId: it.id, cantidad: asignacion[it.id][i] }))
          : undefined;
      return aPagoApi(partes[i], items);
    });

    setEnviando(true);
    try {
      const { data } = await api.post(`/caja/cuentas/${codigo}/pagos`, { pagos });
      const tickets = data.emitidos.map((e, n) => ({ ...e, detalle: detalleParte(partes[indices[n]], indices[n]) }));
      setResultado({ ...data, tickets });
      imprimirTickets(tickets);
      setAsignacion({});
      setCuenta(data);
      if (data.cerrada) onCerrada();
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setEnviando(false);
    }
  }

  function imprimirTickets(tickets) {
    imprimir(
      tickets.map((t) => (
        <TicketComprobante
          key={t.comprobante.id}
          comprobante={t.comprobante}
          pago={{ ...t.pago, recibido: t.pago.vuelto != null ? t.pago.monto + t.pago.vuelto : null }}
          detalle={t.detalle}
          referencia={`Mesa ${cuenta.mesas.join('+')} · ${codigo}`}
          negocio={negocio}
        />
      )),
    );
  }

  return (
    <div className="space-y-4">
      {zona}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-2xl">Mesa {cuenta.mesas.join(' + ')}</h2>
          <p className="text-sm text-stone-600">
            {cuenta.mozo?.nombres} · {cuenta.codigo}
          </p>
        </div>
        <div className="text-right">
          <p className="text-sm text-stone-500">{cuenta.pagado > 0 ? `Pagado ${soles(cuenta.pagado)} · saldo` : 'Total'}</p>
          <p className="text-3xl font-semibold">{soles(cuenta.saldo)}</p>
        </div>
      </div>

      {resultado && (
        <Aviso tipo="exito">
          {resultado.cerrada ? 'Cuenta cobrada. La mesa quedó libre.' : `Pago registrado. Falta cobrar ${soles(resultado.saldo)}.`}
          {resultado.tickets.some((t) => t.pago.vuelto > 0) && ` Vuelto: ${resultado.tickets.filter((t) => t.pago.vuelto > 0).map((t) => soles(t.pago.vuelto)).join(', ')}.`}
          <Boton tamano="sm" className="ml-3" onClick={() => imprimirTickets(resultado.tickets)}>
            Reimprimir ({resultado.tickets.length})
          </Boton>
        </Aviso>
      )}

      <Tarjeta className="p-0 sm:p-0">
        <ul className="divide-y divide-stone-100 text-sm">
          {cuenta.items.map((i) => (
            <li key={i.id} className="flex flex-wrap items-center gap-2 px-4 py-2">
              <span className="flex-1">
                {i.cantidad} × {i.nombre}
                {i.pendientes < i.cantidad && <span className="text-xs text-emerald-700"> · {i.cantidad - i.pendientes} pagadas</span>}
              </span>
              {modo === 'ITEMS' &&
                Array.from({ length: personas }, (_, p) => (
                  <div key={p} className="flex flex-col items-center">
                    <span className="text-xs text-stone-500">P{p + 1}</span>
                    <Contador
                      valor={asignacion[i.id]?.[p] ?? 0}
                      max={i.pendientes - asignadas(i)}
                      onChange={(n) => asignar(i, p, n)}
                      etiqueta={`persona ${p + 1}: ${i.nombre}`}
                    />
                  </div>
                ))}
              <span className="w-20 text-right">{soles(i.subtotal)}</span>
            </li>
          ))}
        </ul>
        <div className="flex justify-between border-t border-stone-200 px-4 py-2 font-semibold">
          <span>Total (incluye IGV)</span>
          <span>{soles(cuenta.total)}</span>
        </div>
      </Tarjeta>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex gap-1 rounded-sm bg-mist p-1 text-sm">
          {MODOS.map((m) => (
            <button
              key={m.valor}
              onClick={() => {
                setModo(m.valor);
                setAsignacion({});
                if (m.valor === 'MONTO') setPartes([parteNueva(cuenta.saldo, 'Pago 1')]);
              }}
              aria-pressed={modo === m.valor}
              className={`rounded-sm px-3 py-1.5 ${modo === m.valor ? 'bg-white font-medium' : 'text-stone-600'}`}
            >
              {m.texto}
            </button>
          ))}
        </div>
        {(modo === 'IGUALES' || modo === 'ITEMS') && (
          <div className="flex items-center gap-2 text-sm">
            <span className="text-stone-600">Personas</span>
            <Contador
              valor={personas}
              max={8 - personas}
              etiqueta="personas"
              onChange={(n) => {
                setPersonas(Math.max(2, n));
                setAsignacion({});
              }}
            />
          </div>
        )}
        {modo === 'MONTO' && (
          <Boton tamano="sm" onClick={() => setPartes((p) => [...p, parteNueva(Math.max(0, (c(cuenta.saldo) - c(suma)) / 100), `Pago ${p.length + 1}`)])}>
            Agregar pago
          </Boton>
        )}
        <Boton tamano="sm" variante="fantasma" onClick={() => imprimir(<TicketPrecuenta cuenta={cuenta} negocio={negocio} />)}>
          Imprimir precuenta
        </Boton>
      </div>

      {modo === 'ITEMS' && sinAsignar > 0 && <p className="text-sm text-amber-800">Sin asignar: {soles(sinAsignar)} (quedará pendiente en la cuenta)</p>}

      <div className="grid gap-3 md:grid-cols-2">
        {partes.map((p, i) =>
          modo === 'ITEMS' && c(p.monto) === 0 ? null : (
            <Tarjeta key={i}>
              <FormularioPago parte={p} montoEditable={modo === 'MONTO'} onChange={(nueva) => setPartes((lista) => lista.map((x, j) => (j === i ? nueva : x)))} />
              {modo === 'MONTO' && partes.length > 1 && (
                <Boton tamano="sm" variante="fantasma" className="mt-2" onClick={() => setPartes((lista) => lista.filter((_, j) => j !== i))}>
                  Quitar este pago
                </Boton>
              )}
            </Tarjeta>
          ),
        )}
      </div>

      {error && <Aviso tipo="error">{error}</Aviso>}
      <div className="flex flex-wrap items-center gap-3">
        <Boton variante="primario" tamano="lg" disabled={enviando || !cajaAbierta || cuenta.saldo === 0} onClick={cobrar}>
          {enviando ? 'Cobrando…' : `Cobrar ${soles(suma)} e imprimir`}
        </Boton>
        {c(suma) < c(cuenta.saldo) && suma > 0 && <span className="text-sm text-stone-600">Quedará un saldo de {soles((c(cuenta.saldo) - c(suma)) / 100)}</span>}
        {!cajaAbierta && <span className="text-sm text-red-700">Abre la caja para cobrar</span>}
      </div>
    </div>
  );
}

export default function CobrarMesas() {
  const { sesion, negocio } = useOutletContext();
  const [cuentas, setCuentas] = useState(null);
  const [elegida, setElegida] = useState(null);
  const [error, setError] = useState('');

  const cargar = useCallback(() => {
    api
      .get('/caja/cuentas')
      .then(({ data }) => setCuentas(data))
      .catch((e) => setError(mensajeError(e)));
  }, []);

  useEffect(() => {
    cargar();
    const socket = obtenerSocket();
    ['mesa:actualizada', 'cuenta:solicitada', 'caja:actualizada'].forEach((e) => socket.on(e, cargar));
    return () => ['mesa:actualizada', 'cuenta:solicitada', 'caja:actualizada'].forEach((e) => socket.off(e, cargar));
  }, [cargar]);

  return (
    <div className="grid gap-4 lg:grid-cols-[300px_1fr]">
      <aside className="space-y-2">
        <h1 className="text-2xl">Cuentas por cobrar</h1>
        {error && <Aviso tipo="error">{error}</Aviso>}
        {cuentas?.length === 0 && <p className="text-sm text-stone-500">No hay mesas con consumo.</p>}
        {cuentas?.map((cta) => (
          <button
            key={cta.codigo}
            onClick={() => setElegida(cta.codigo)}
            className={`w-full rounded-none border-2 bg-white p-3 text-left ${elegida === cta.codigo ? 'border-ink' : 'border-stone-200 hover:border-stone-300'}`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-lg font-bold">Mesa {cta.mesas.join('+')}</span>
              <span className="font-semibold">{soles(cta.saldo)}</span>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-stone-500">
              {cta.cuentaSolicitadaAt && <Insignia color="violeta">Pidió la cuenta</Insignia>}
              {cta.pagado > 0 && <Insignia color="verde">Pago parcial</Insignia>}
              <span>
                {cta.mozo?.nombres} · {minutosDesde(cta.createdAt)} min
              </span>
            </div>
          </button>
        ))}
      </aside>
      <section>
        {elegida ? (
          <CobroCuenta
            key={elegida}
            codigo={elegida}
            negocio={negocio}
            cajaAbierta={Boolean(sesion?.abierta)}
            onCerrada={() => {
              cargar();
            }}
          />
        ) : (
          <div className="rounded-none border border-dashed border-stone-300 p-10 text-center text-stone-500">Elige una mesa para cobrar</div>
        )}
      </section>
    </div>
  );
}
