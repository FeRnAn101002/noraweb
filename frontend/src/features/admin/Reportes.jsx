import { useCallback, useEffect, useState } from 'react';
import { api, mensajeError, sesion as sesionApi, soles } from '../../lib/api';
import { hoyLima, sumarDias } from '../../lib/fechas';
import { Aviso, Boton, Campo, Tarjeta, claseInput } from '../../components/ui';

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

function Metrica({ etiqueta, valor }) {
  return (
    <div className="rounded-none bg-white p-4 ring-1 ring-stone-200">
      <p className="text-sm text-stone-500">{etiqueta}</p>
      <p className="text-2xl font-semibold">{valor}</p>
    </div>
  );
}

// Barras apiladas por canal para cada día (sin librerías: escala lineal sobre el día de mayor venta)
function GraficoDias({ dias }) {
  const maximo = Math.max(...dias.map((d) => d.total), 1);
  return (
    <div>
      <div className="flex h-48 items-end gap-1 overflow-x-auto pb-1" role="img" aria-label="Ventas por día y canal">
        {dias.map((d) => (
          <div key={d.fecha} className="flex min-w-6 flex-1 flex-col items-center gap-1" title={`${d.fecha}: ${soles(d.total)}`}>
            <div className="flex w-full flex-col-reverse overflow-hidden rounded-t" style={{ height: `${(d.total / maximo) * 170}px` }}>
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
      <div className="mt-1 h-2 rounded-full bg-mist">
        <div className="h-2 rounded-full bg-ink" style={{ width: `${maximo ? (valor / maximo) * 100 : 0}%` }} />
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
  const productosTabla = datos?.productos.slice(0, 6) ?? [];

  return (
    <div className="constancia space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-4xl">Reportes de ventas</h1>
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

      <Tarjeta className="print:hidden">
        <div className="flex flex-wrap items-end gap-3">
          {atajos.map((a) => (
            <Boton key={a.texto} tamano="sm" variante={rango.desde === a.desde && rango.hasta === a.hasta ? 'primario' : 'secundario'} onClick={() => setRango({ desde: a.desde, hasta: a.hasta })}>
              {a.texto}
            </Boton>
          ))}
          <Campo etiqueta="Desde">
            <input type="date" value={rango.desde} max={rango.hasta} onChange={(e) => e.target.value && setRango((r) => ({ ...r, desde: e.target.value }))} className={claseInput} />
          </Campo>
          <Campo etiqueta="Hasta">
            <input type="date" value={rango.hasta} min={rango.desde} onChange={(e) => e.target.value && setRango((r) => ({ ...r, hasta: e.target.value }))} className={claseInput} />
          </Campo>
        </div>
      </Tarjeta>

      {error && <Aviso tipo="error">{error}</Aviso>}
      {!datos && !error && <p className="text-stone-500">Calculando…</p>}

      {datos && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            <Metrica etiqueta="Ventas" valor={soles(datos.kpis.totalVentas)} />
            <Metrica etiqueta="Pedidos" valor={datos.kpis.totalPedidos} />
            <Metrica etiqueta="Ticket promedio" valor={soles(datos.kpis.ticketPromedio)} />
            <Metrica etiqueta="Unidades vendidas" valor={datos.kpis.unidades} />
            <Metrica etiqueta="Cancelaciones web" valor={datos.kpis.cancelacionesWeb} />
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <Tarjeta className="lg:col-span-2">
              <h2 className="mb-3 text-lg">Ventas por día</h2>
              <GraficoDias dias={datos.ventasPorDia} />
            </Tarjeta>
            <Tarjeta className="space-y-3">
              <h2 className="text-lg">Por canal</h2>
              {datos.canales.map((cn) => (
                <BarraHorizontal key={cn.canal} etiqueta={`${CANALES[cn.canal].texto} (${cn.pedidos})`} valor={cn.total} maximo={datos.kpis.totalVentas} texto={soles(cn.total)} />
              ))}
              <h2 className="pt-2 text-lg">Por método de pago</h2>
              {datos.metodos.map((m) => (
                <BarraHorizontal key={m.metodo} etiqueta={`${METODOS[m.metodo]} (${m.pagos})`} valor={m.total} maximo={maxMetodo} texto={soles(m.total)} />
              ))}
            </Tarjeta>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Tarjeta className="space-y-3">
              <h2 className="text-lg">Productos más vendidos</h2>
              {datos.productos.length === 0 && <p className="text-sm text-stone-500">Sin ventas en el rango.</p>}
              {datos.productos.map((p) => (
                <BarraHorizontal key={p.id} etiqueta={p.nombre} valor={p.unidades} maximo={maxProducto} texto={`${p.unidades} u. · ${soles(p.monto)}`} />
              ))}
            </Tarjeta>

            <Tarjeta className="overflow-x-auto">
              <h2 className="text-lg">Demanda promedio por día de la semana</h2>
              <p className="text-sm text-stone-600">Unidades promedio por día, para planificar la producción.</p>
              {productosTabla.length > 0 ? (
                <table className="mt-3 w-full text-sm">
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
                          <td className="py-1 pr-2">
                            {fila.dia} <span className="text-xs text-stone-400">({fila.cantidadDias})</span>
                          </td>
                          {productosTabla.map((p) => (
                            <td key={p.id} className="px-1 py-1 text-right tabular-nums">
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
            </Tarjeta>
          </div>
        </>
      )}
    </div>
  );
}
