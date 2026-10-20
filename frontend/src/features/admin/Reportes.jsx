import { useCallback, useEffect, useState } from 'react';
import { api, mensajeError, sesion as sesionApi, soles } from '../../lib/api';
import { hoyLima, sumarDias } from '../../lib/fechas';
import { Aviso, Boton } from '../../components/ui';

const CANALES = {
  SALON: { texto: 'Salón', clase: 'bg-ink' },
  WEB: { texto: 'Web', clase: 'bg-maiz-oscuro' },
  MOSTRADOR: { texto: 'Para llevar', clase: 'bg-steel' },
};
const METODOS = { EFECTIVO: 'Efectivo', YAPE: 'Yape', TARJETA: 'Tarjeta (POS)', PASARELA: 'En línea (Izipay)' };

function primerDiaMes(iso) {
  return `${iso.slice(0, 8)}01`;
}
// Encabezados de tabla compactos: "Pastel de choclo salado con pollo" → "Pastel salado"
const nombreCorto = (nombre) =>
  nombre
    .replace(/\s*\(.*\)/, '')
    .replace('de choclo ', '')
    .replace(/ con .*/, '')
    .slice(0, 18);
const corto = (iso) => new Intl.DateTimeFormat('es-PE', { weekday: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`));

// Panel compacto: el tablero debe caber en una pantalla de laptop
function Panel({ className = '', ...props }) {
  return <section className={`rounded-2xl border border-porcelain bg-white p-4 ${className}`} {...props} />;
}

function Metrica({ etiqueta, valor, className = '' }) {
  return (
    <div className={`rounded-2xl border border-porcelain bg-white px-4 py-3 ${className}`}>
      <p className="text-xs text-stone-500">{etiqueta}</p>
      <p className="text-xl font-semibold tabular-nums">{valor}</p>
    </div>
  );
}

// Barras apiladas por canal para cada día (sin librerías: escala lineal sobre el día de mayor venta)
function GraficoDias({ dias }) {
  const maximo = Math.max(...dias.map((d) => d.total), 1);
  return (
    <div>
      <div className="flex h-36 items-end gap-1 overflow-x-auto pb-1" role="img" aria-label="Ventas por día y canal">
        {dias.map((d) => (
          <div key={d.fecha} className="flex min-w-6 flex-1 flex-col items-center gap-1" title={`${d.fecha}: ${soles(d.total)}`}>
            <div className="flex w-full flex-col-reverse overflow-hidden rounded-t" style={{ height: `${(d.total / maximo) * 136}px` }}>
              {Object.keys(CANALES).map((cn) => (d[cn] > 0 ? <div key={cn} className={CANALES[cn].clase} style={{ height: `${(d[cn] / d.total) * 100}%` }} /> : null))}
            </div>
          </div>
        ))}
      </div>
      {dias.length <= 31 && (
        <div className="flex gap-1 overflow-x-auto">
          {dias.map((d) => (
            <span key={d.fecha} className="min-w-6 flex-1 text-center text-xs text-stone-500">
              {corto(d.fecha)}
            </span>
          ))}
        </div>
      )}
      <div className="mt-2 flex flex-wrap gap-3 text-xs text-stone-600">
        {Object.entries(CANALES).map(([cn, v]) => (
          <span key={cn} className="flex items-center gap-1">
            <span className={`h-3 w-3 rounded-sm ${v.clase}`} />
            {v.texto}
          </span>
        ))}
      </div>
    </div>
  );
}

function BarraHorizontal({ etiqueta, valor, maximo, texto }) {
  return (
    <div>
      <div className="flex justify-between text-sm">
        <span>{etiqueta}</span>
        <span className="font-medium">{texto}</span>
      </div>
      <div className="mt-1 h-1.5 rounded-full bg-mist">
        <div className="h-1.5 rounded-full bg-ink" style={{ width: `${maximo ? (valor / maximo) * 100 : 0}%` }} />
      </div>
    </div>
  );
}

// CU15: reportes de ventas para planificar la producción
export default function Reportes() {
  const hoy = hoyLima();
  const [rango, setRango] = useState({ desde: sumarDias(hoy, -6), hasta: hoy });
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState('');
  const [verTodos, setVerTodos] = useState(false);

  const cargar = useCallback(() => {
    setError('');
    api
      .get('/admin/reportes/resumen', { params: rango })
      .then(({ data }) => setDatos(data))
      .catch((e) => setError(mensajeError(e)));
  }, [rango]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  async function descargarCsv() {
    try {
      const respuesta = await fetch(`/api/admin/reportes/ventas.csv?desde=${rango.desde}&hasta=${rango.hasta}`, {
        headers: { Authorization: `Bearer ${sesionApi.token()}` },
      });
      if (!respuesta.ok) throw new Error('No se pudo generar el archivo');
      const url = URL.createObjectURL(await respuesta.blob());
      const enlace = Object.assign(document.createElement('a'), { href: url, download: `ventas_${rango.desde}_${rango.hasta}.csv` });
      enlace.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(e.message);
    }
  }

  const atajos = [
    { texto: 'Hoy', desde: hoy, hasta: hoy },
    { texto: 'Últimos 7 días', desde: sumarDias(hoy, -6), hasta: hoy },
    { texto: 'Este mes', desde: primerDiaMes(hoy), hasta: hoy },
    { texto: 'Últimos 30 días', desde: sumarDias(hoy, -29), hasta: hoy },
  ];
  const maxProducto = Math.max(...(datos?.productos.map((p) => p.unidades) ?? [0]), 0);
  const maxMetodo = Math.max(...(datos?.metodos.map((m) => m.total) ?? [0]), 0);
  const productosTabla = datos?.productos.slice(0, 5) ?? [];
  const masVendidos = verTodos ? (datos?.productos ?? []) : productosTabla;
  // Solo lo que tuvo movimiento: los canales y métodos en cero alargan el tablero sin decir nada
  const canales = datos?.canales.filter((cn) => cn.pedidos > 0) ?? [];
  const metodos = datos?.metodos.filter((m) => m.pagos > 0) ?? [];
  const claseFecha =
    'rounded-lg border border-steel bg-white px-2.5 py-1.5 text-sm text-ink focus:border-ink focus:ring-1 focus:ring-ink focus:outline-none';

  return (
    <div className="constancia space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl">Reportes de ventas</h1>
          <p className="text-sm text-stone-600">Fecha de venta: día de recojo (web) o de consumo (salón y para llevar).</p>
        </div>
        <div className="flex flex-wrap gap-2 print:hidden">
          <Boton tamano="sm" onClick={descargarCsv}>
            Descargar Excel (CSV)
          </Boton>
          <Boton tamano="sm" onClick={() => window.print()}>
            Imprimir / PDF
          </Boton>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 print:hidden">
        <div role="group" aria-label="Rango rápido" className="flex max-w-full gap-1 overflow-x-auto rounded-full bg-white p-1 ring-1 ring-porcelain">
          {atajos.map((a) => {
            const activo = rango.desde === a.desde && rango.hasta === a.hasta;
            return (
              <button
                key={a.texto}
                type="button"
                aria-pressed={activo}
                onClick={() => setRango({ desde: a.desde, hasta: a.hasta })}
                className={`min-h-9 shrink-0 rounded-full px-3.5 text-sm whitespace-nowrap transition-colors duration-150 ${activo ? 'bg-ink font-medium text-white' : 'text-charcoal hover:bg-mist hover:text-ink'}`}
              >
                {a.texto}
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center gap-3 text-sm text-charcoal">
          <label className="flex items-center gap-2">
            Desde
            <input type="date" value={rango.desde} max={rango.hasta} onChange={(e) => e.target.value && setRango((r) => ({ ...r, desde: e.target.value }))} className={claseFecha} />
          </label>
          <label className="flex items-center gap-2">
            Hasta
            <input type="date" value={rango.hasta} min={rango.desde} onChange={(e) => e.target.value && setRango((r) => ({ ...r, hasta: e.target.value }))} className={claseFecha} />
          </label>
        </div>
      </div>

      {error && <Aviso tipo="error">{error}</Aviso>}
      {!datos && !error && <p className="text-stone-500">Calculando…</p>}

      {datos && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            <Metrica etiqueta="Ventas" valor={soles(datos.kpis.totalVentas)} />
            <Metrica etiqueta="Pedidos" valor={datos.kpis.totalPedidos} />
            <Metrica etiqueta="Ticket promedio" valor={soles(datos.kpis.ticketPromedio)} />
            <Metrica etiqueta="Unidades vendidas" valor={datos.kpis.unidades} />
            <Metrica etiqueta="Cancelaciones web" valor={datos.kpis.cancelacionesWeb} className="col-span-2 md:col-span-1" />
          </div>

          <div className="grid gap-3 md:grid-cols-3">
            <Panel className="md:col-span-2">
              <h2 className="mb-2 text-lg">Ventas por día</h2>
              <GraficoDias dias={datos.ventasPorDia} />
            </Panel>
            <Panel className="space-y-2.5">
              <h2 className="text-lg">Por canal</h2>
              {canales.length === 0 && <p className="text-sm text-stone-500">Sin ventas en el rango.</p>}
              {canales.map((cn) => (
                <BarraHorizontal key={cn.canal} etiqueta={`${CANALES[cn.canal].texto} (${cn.pedidos})`} valor={cn.total} maximo={datos.kpis.totalVentas} texto={soles(cn.total)} />
              ))}
              <h2 className="pt-1 text-lg">Por método de pago</h2>
              {metodos.length === 0 && <p className="text-sm text-stone-500">Sin pagos en el rango.</p>}
              {metodos.map((m) => (
                <BarraHorizontal key={m.metodo} etiqueta={`${METODOS[m.metodo]} (${m.pagos})`} valor={m.total} maximo={maxMetodo} texto={soles(m.total)} />
              ))}
            </Panel>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <Panel className="space-y-2.5">
              <h2 className="text-lg">Productos más vendidos</h2>
              {datos.productos.length === 0 && <p className="text-sm text-stone-500">Sin ventas en el rango.</p>}
              {masVendidos.map((p) => (
                <BarraHorizontal key={p.id} etiqueta={p.nombre} valor={p.unidades} maximo={maxProducto} texto={`${p.unidades} u. · ${soles(p.monto)}`} />
              ))}
              {datos.productos.length > productosTabla.length && (
                <button type="button" onClick={() => setVerTodos((v) => !v)} className="min-h-9 text-sm font-medium text-ink underline underline-offset-4 print:hidden">
                  {verTodos ? 'Ver solo los 5 primeros' : `Ver los ${datos.productos.length} productos`}
                </button>
              )}
            </Panel>

            <Panel className="overflow-x-auto">
              <h2 className="text-lg">Demanda promedio por día de la semana</h2>
              <p className="text-sm text-stone-600">Unidades promedio por día, para planificar la producción.</p>
              {productosTabla.length > 0 ? (
                <table className="mt-2 w-full text-sm">
                  <thead>
                    <tr className="text-left text-stone-500">
                      <th className="py-1 pr-2 font-medium">Día</th>
                      {productosTabla.map((p) => (
                        <th key={p.id} className="px-1 py-1 text-right font-medium" title={p.nombre}>
                          {nombreCorto(p.nombre)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {[1, 2, 3, 4, 5, 6, 0].map((d) => {
                      const fila = datos.promedioSemana[d];
                      return (
                        <tr key={fila.dia} className={d === 0 || d === 6 ? 'bg-porcelain' : ''}>
                          <td className="py-0.5 pr-2">
                            {fila.dia} <span className="text-xs text-stone-500">({fila.cantidadDias})</span>
                          </td>
                          {productosTabla.map((p) => (
                            <td key={p.id} className="px-1 py-0.5 text-right tabular-nums">
                              {fila.cantidadDias ? fila.productos[p.id] : '—'}
                            </td>
                          ))}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              ) : (
                <p className="mt-2 text-sm text-stone-500">Sin ventas en el rango.</p>
              )}
            </Panel>
          </div>
        </>
      )}
    </div>
  );
}
