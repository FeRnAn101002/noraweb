import { useCallback, useEffect, useState } from 'react';
import { api, mensajeError } from '../../lib/api';
import { obtenerSocket } from '../../lib/socket';
import { Aviso, Boton, Campo, Insignia, Tarjeta, claseInput } from '../../components/ui';

const PORCIONES_POR_FUENTE = 12;

function fechaLarga(iso) {
  const texto = new Intl.DateTimeFormat('es-PE', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(
    new Date(`${iso}T00:00:00Z`),
  );
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

// Selector numérico con botones grandes: ±1 y ±1 fuente (12) para pasteles
function Contador({ valor, onChange, pasoGrande, etiqueta }) {
  const cambiar = (delta) => onChange(Math.max(0, (Number(valor) || 0) + delta));
  return (
    <div className="flex items-center gap-1.5">
      {pasoGrande && (
        <Boton type="button" tamano="lg" className="w-14 px-0" onClick={() => cambiar(-pasoGrande)} aria-label={`Quitar una fuente de ${etiqueta}`}>
          −{pasoGrande}
        </Boton>
      )}
      <Boton type="button" tamano="lg" className="w-12 px-0" onClick={() => cambiar(-1)} aria-label={`Restar uno a ${etiqueta}`}>
        −
      </Boton>
      <input
        type="number"
        inputMode="numeric"
        min={0}
        value={valor}
        onChange={(e) => onChange(e.target.value === '' ? '' : Math.max(0, Math.floor(Number(e.target.value))))}
        className={`${claseInput} w-20! text-center text-xl font-semibold`}
        aria-label={`Cantidad producida de ${etiqueta}`}
      />
      <Boton type="button" tamano="lg" className="w-12 px-0" onClick={() => cambiar(1)} aria-label={`Sumar uno a ${etiqueta}`}>
        +
      </Boton>
      {pasoGrande && (
        <Boton type="button" tamano="lg" className="w-14 px-0" onClick={() => cambiar(pasoGrande)} aria-label={`Agregar una fuente de ${etiqueta}`}>
          +{pasoGrande}
        </Boton>
      )}
    </div>
  );
}

function BarraVentas({ fila }) {
  const total = fila.produccion || 1;
  const vendido = Math.min(100, (fila.vendido / total) * 100);
  const reservado = Math.min(100 - vendido, (fila.reservado / total) * 100);
  return (
    <div className="flex h-2.5 overflow-hidden rounded-full bg-stone-100" aria-hidden="true">
      <div className="bg-choclo-500" style={{ width: `${vendido}%` }} />
      <div className="bg-amber-300" style={{ width: `${reservado}%` }} />
    </div>
  );
}

function FilaRegistrada({ fila, esAdmin, onAjustado }) {
  const [abierto, setAbierto] = useState(false);
  const [produccion, setProduccion] = useState(fila.produccion);
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const agotado = fila.disponible === 0;

  async function guardar(e) {
    e.preventDefault();
    if (motivo.trim().length < 3) {
      setError('Indica el motivo del ajuste');
      return;
    }
    setGuardando(true);
    try {
      const { data } = await api.patch(`/stock/dia/${fila.productoId}`, { produccion: Number(produccion), motivo });
      onAjustado(data);
      setAbierto(false);
      setMotivo('');
    } catch (err) {
      setError(mensajeError(err));
    } finally {
      setGuardando(false);
    }
  }

  return (
    <li className="py-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="min-w-48 flex-1">
          <p className="font-medium">{fila.nombre}</p>
          <p className="text-xs text-stone-500">{fila.categoria}</p>
        </div>
        <dl className="grid grid-cols-4 gap-3 text-center text-sm">
          <div>
            <dt className="text-xs text-stone-500">Producido</dt>
            <dd className="font-semibold">{fila.produccion}</dd>
          </div>
          <div>
            <dt className="text-xs text-stone-500">Vendido</dt>
            <dd className="font-semibold">{fila.vendido}</dd>
          </div>
          <div>
            <dt className="text-xs text-stone-500">En pago</dt>
            <dd className="font-semibold">{fila.reservado}</dd>
          </div>
          <div>
            <dt className="text-xs text-stone-500">Quedan</dt>
            <dd className={`text-lg font-bold ${agotado ? 'text-red-700' : 'text-emerald-700'}`}>{fila.disponible}</dd>
          </div>
        </dl>
        {agotado && <Insignia color="rojo">Agotado</Insignia>}
        {esAdmin && !abierto && (
          <Boton tamano="sm" onClick={() => setAbierto(true)}>
            Ajustar
          </Boton>
        )}
      </div>
      <div className="mt-2">
        <BarraVentas fila={fila} />
      </div>
      {abierto && (
        <form onSubmit={guardar} className="mt-3 flex flex-wrap items-end gap-3 rounded-lg bg-stone-50 p-3" noValidate>
          <Campo etiqueta="Nueva producción" ayuda={`Mínimo ${fila.vendido + fila.reservado} (ya vendido o en pago)`}>
            <input
              type="number"
              min={0}
              value={produccion}
              onChange={(e) => setProduccion(e.target.value)}
              className={`${claseInput} w-28!`}
            />
          </Campo>
          <Campo etiqueta="Motivo" className="min-w-56 flex-1" error={error}>
            <input
              value={motivo}
              onChange={(e) => {
                setMotivo(e.target.value);
                setError('');
              }}
              placeholder="Se quemó una fuente"
              className={claseInput}
            />
          </Campo>
          <div className="flex gap-2">
            <Boton type="button" variante="fantasma" onClick={() => setAbierto(false)}>
              Cancelar
            </Boton>
            <Boton variante="primario" disabled={guardando}>
              {guardando ? 'Guardando…' : 'Guardar ajuste'}
            </Boton>
          </div>
        </form>
      )}
    </li>
  );
}

function AjusteContinuo({ producto, onAjustado }) {
  const [stockActual, setStockActual] = useState(producto.stockActual);
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState('');
  const cambiado = Number(stockActual) !== producto.stockActual;

  async function guardar(e) {
    e.preventDefault();
    if (motivo.trim().length < 3) {
      setError('Indica el motivo (reposición, conteo…)');
      return;
    }
    try {
      const { data } = await api.patch(`/stock/continuo/${producto.productoId}`, { stockActual: Number(stockActual), motivo });
      onAjustado(data);
      setMotivo('');
    } catch (err) {
      setError(mensajeError(err));
    }
  }

  return (
    <form onSubmit={guardar} className="flex flex-wrap items-end gap-3 py-3" noValidate>
      <p className="min-w-40 flex-1 font-medium">{producto.nombre}</p>
      <Campo etiqueta="Unidades">
        <input type="number" min={0} value={stockActual} onChange={(e) => setStockActual(e.target.value)} className={`${claseInput} w-24!`} />
      </Campo>
      {cambiado && (
        <>
          <Campo etiqueta="Motivo" error={error} className="min-w-48 flex-1">
            <input
              value={motivo}
              onChange={(e) => {
                setMotivo(e.target.value);
                setError('');
              }}
              placeholder="Reposición de proveedor"
              className={claseInput}
            />
          </Campo>
          <Boton variante="primario">Guardar</Boton>
        </>
      )}
    </form>
  );
}

/**
 * CU12 Registrar stock diario. Cocina registra la producción una vez al día;
 * el administrador (modo "admin") además ajusta con motivo y repone bebidas.
 */
export default function StockDelDia({ modo = 'cocina' }) {
  const esAdmin = modo === 'admin';
  const [stock, setStock] = useState(null);
  const [cantidades, setCantidades] = useState({});
  const [confirmando, setConfirmando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState('');
  const [exito, setExito] = useState('');

  const cargar = useCallback(() => {
    api
      .get('/stock/dia')
      .then(({ data }) => {
        setStock(data);
        setError('');
      })
      .catch((e) => setError(mensajeError(e)));
  }, []);

  useEffect(() => {
    cargar();
    const socket = obtenerSocket();
    socket.on('stock:actualizado', cargar);
    return () => socket.off('stock:actualizado', cargar);
  }, [cargar]);

  if (!stock) return error ? <Aviso tipo="error">{error}</Aviso> : <p className="text-stone-500">Cargando stock…</p>;

  const pendientes = stock.diarios.filter((d) => !d.registrado);
  const registrados = stock.diarios.filter((d) => d.registrado);
  const items = pendientes
    .filter((d) => cantidades[d.productoId] !== undefined && cantidades[d.productoId] !== '')
    .map((d) => ({ productoId: d.productoId, produccion: Number(cantidades[d.productoId]) }));

  async function registrar() {
    setEnviando(true);
    setError('');
    try {
      const { data } = await api.post('/stock/dia/produccion', { items });
      setStock(data);
      setCantidades({});
      setConfirmando(false);
      setExito(`Producción registrada. El catálogo ya muestra la disponibilidad de ${items.length} producto(s).`);
    } catch (err) {
      setError(mensajeError(err));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-2xl font-semibold">Stock del día</h1>
        <p className="text-stone-600">{fechaLarga(stock.fecha)}</p>
      </div>

      {error && <Aviso tipo="error">{error}</Aviso>}
      {exito && <Aviso tipo="exito">{exito}</Aviso>}

      {pendientes.length > 0 && (
        <Tarjeta>
          <h2 className="text-lg font-semibold">Registrar producción</h2>
          <p className="mt-1 text-sm text-stone-600">
            Ingresa lo producido hoy en porciones o unidades. Se registra <strong>una sola vez</strong>; las correcciones las hace la
            administradora.
          </p>
          <ul className="mt-2 divide-y divide-stone-100">
            {pendientes.map((d) => {
              const esPastel = d.nombre.toLowerCase().includes('pastel');
              const valor = cantidades[d.productoId] ?? '';
              return (
                <li key={d.productoId} className="flex flex-wrap items-center justify-between gap-3 py-4">
                  <div>
                    <p className="font-medium">{d.nombre}</p>
                    <p className="text-xs text-stone-500">
                      {esPastel && valor !== '' ? `≈ ${(Number(valor) / PORCIONES_POR_FUENTE).toFixed(1)} fuentes · ` : ''}
                      {d.vendido > 0 ? `${d.vendido} ya vendidas por preventa` : d.categoria}
                    </p>
                  </div>
                  <Contador
                    etiqueta={d.nombre}
                    valor={valor}
                    pasoGrande={esPastel ? PORCIONES_POR_FUENTE : null}
                    onChange={(v) => {
                      setCantidades((c) => ({ ...c, [d.productoId]: v }));
                      setExito('');
                      setConfirmando(false);
                    }}
                  />
                </li>
              );
            })}
          </ul>

          {!confirmando ? (
            <Boton variante="primario" tamano="lg" className="mt-3 w-full sm:w-auto" disabled={items.length === 0} onClick={() => setConfirmando(true)}>
              Registrar producción ({items.length})
            </Boton>
          ) : (
            <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-4">
              <p className="font-medium text-amber-900">¿Confirmas estas cantidades?</p>
              <ul className="mt-2 text-sm text-amber-900">
                {items.map((i) => (
                  <li key={i.productoId}>
                    {stock.diarios.find((d) => d.productoId === i.productoId).nombre}: <strong>{i.produccion}</strong>
                  </li>
                ))}
              </ul>
              <div className="mt-3 flex gap-2">
                <Boton variante="primario" tamano="lg" disabled={enviando} onClick={registrar}>
                  {enviando ? 'Registrando…' : 'Sí, registrar'}
                </Boton>
                <Boton tamano="lg" onClick={() => setConfirmando(false)}>
                  Revisar
                </Boton>
              </div>
            </div>
          )}
        </Tarjeta>
      )}

      {registrados.length > 0 && (
        <Tarjeta>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">Disponibilidad en vivo</h2>
            <Insignia color="verde">Se actualiza solo</Insignia>
          </div>
          <ul className="divide-y divide-stone-100">
            {registrados.map((d) => (
              <FilaRegistrada key={d.productoId} fila={d} esAdmin={esAdmin} onAjustado={setStock} />
            ))}
          </ul>
        </Tarjeta>
      )}

      {esAdmin && stock.continuos.length > 0 && (
        <Tarjeta>
          <h2 className="text-lg font-semibold">Bebidas (stock continuo)</h2>
          <p className="text-sm text-stone-600">Corrige el conteo o registra reposiciones. Queda en la auditoría.</p>
          <div className="divide-y divide-stone-100">
            {stock.continuos.map((p) => (
              <AjusteContinuo key={`${p.productoId}-${p.stockActual}`} producto={p} onAjustado={setStock} />
            ))}
          </div>
        </Tarjeta>
      )}
    </div>
  );
}
