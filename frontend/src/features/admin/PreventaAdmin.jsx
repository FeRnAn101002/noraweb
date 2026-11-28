import { useCallback, useEffect, useState } from 'react';
import { api, mensajeError } from '../../lib/api';
import { Aviso, Boton, Tarjeta } from '../../components/ui';

const formatoDia = new Intl.DateTimeFormat('es-PE', { weekday: 'short', day: 'numeric', timeZone: 'UTC' });
const esFinDeSemana = (iso) => [0, 6].includes(new Date(`${iso}T00:00:00Z`).getUTCDay());

/**
 * Cupo máximo que se puede vender por web para cada día antes de que cocina registre la producción.
 * Resuelve el vacío entre RN04 (pedidos hasta 7 días antes) y RN01 (stock se registra el mismo día).
 */
export default function PreventaAdmin() {
  const [datos, setDatos] = useState(null);
  const [cambios, setCambios] = useState({}); // "productoId|fecha" → cupo
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [guardando, setGuardando] = useState(false);

  const cargar = useCallback(() => {
    api
      .get('/stock/preventa')
      .then(({ data }) => setDatos(data))
      .catch((e) => setError(mensajeError(e)));
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  if (!datos) return error ? <Aviso tipo="error">{error}</Aviso> : <p className="text-stone-500">Cargando…</p>;

  const pendientes = Object.keys(cambios).length;

  async function guardar() {
    const porFecha = {};
    for (const [clave, cupo] of Object.entries(cambios)) {
      const [productoId, fecha] = clave.split('|');
      (porFecha[fecha] ??= []).push({ productoId: Number(productoId), cupoPreventa: Number(cupo) });
    }
    setGuardando(true);
    setError('');
    try {
      let ultimo = null;
      for (const [fecha, items] of Object.entries(porFecha)) {
        ({ data: ultimo } = await api.put(`/stock/preventa/${fecha}`, { items }));
      }
      setDatos(ultimo);
      setCambios({});
      setAviso('Cupos de preventa guardados');
    } catch (err) {
      setError(mensajeError(err));
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-4xl">Cupos de preventa web</h1>
          <p className="text-sm text-stone-600">
            Opcional. Lo que pongas aquí se vende por la web al instante, sin pasar por aprobación. Cuando se acaba o no hay cupo, los clientes
            igual pueden pedir y la solicitud te llega en Solicitudes para que la apruebes.
          </p>
        </div>
        <Boton variante="primario" disabled={pendientes === 0 || guardando} onClick={guardar}>
          {guardando ? 'Guardando…' : `Guardar cambios${pendientes ? ` (${pendientes})` : ''}`}
        </Boton>
      </div>

      {error && <Aviso tipo="error">{error}</Aviso>}
      {aviso && <Aviso tipo="exito">{aviso}</Aviso>}

      <Tarjeta className="overflow-x-auto p-0 sm:p-0">
        <table className="w-full min-w-[720px] text-sm">
          <thead>
            <tr className="border-b border-stone-200 text-left">
              <th className="px-4 py-3 font-medium">Producto</th>
              {datos.fechas.map((f, i) => (
                <th key={f} className={`px-2 py-3 text-center font-medium capitalize ${esFinDeSemana(f) ? 'bg-porcelain' : ''}`}>
                  {i === 0 ? 'Hoy' : formatoDia.format(new Date(`${f}T00:00:00Z`))}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {datos.productos.map((p) => (
              <tr key={p.productoId}>
                <td className="min-w-44 px-4 py-3 font-medium">{p.nombre}</td>
                {p.dias.map((d) => {
                  const clave = `${p.productoId}|${d.fecha}`;
                  const valor = cambios[clave] ?? d.cupoPreventa;
                  const ocupado = d.vendido + d.reservado;
                  return (
                    <td key={d.fecha} className={`px-2 py-2 text-center ${esFinDeSemana(d.fecha) ? 'bg-porcelain' : ''}`}>
                      {d.produccion != null ? (
                        <div title="Producción registrada: ya no se usa el cupo">
                          <span className="font-semibold">{d.produccion}</span>
                          <div className="text-xs text-stone-500">producido</div>
                        </div>
                      ) : (
                        <>
                          <input
                            type="number"
                            min={ocupado}
                            value={valor}
                            onChange={(e) => {
                              setAviso('');
                              setCambios((c) => {
                                const siguiente = { ...c };
                                if (Number(e.target.value) === d.cupoPreventa) delete siguiente[clave];
                                else siguiente[clave] = e.target.value === '' ? 0 : Math.max(0, Math.floor(Number(e.target.value)));
                                return siguiente;
                              });
                            }}
                            className={`min-h-9 w-16 rounded-sm border px-1 py-1 text-center ${cambios[clave] !== undefined ? 'border-ink bg-porcelain' : 'border-steel'}`}
                            aria-label={`Cupo de ${p.nombre} para ${d.fecha}`}
                          />
                          <div className="mt-0.5 text-xs text-stone-500">{ocupado > 0 ? `${ocupado} vendidas` : ' '}</div>
                        </>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </Tarjeta>
      <p className="text-xs text-stone-500">
        Las columnas resaltadas son fines de semana. El cupo no puede ser menor que lo ya vendido para ese día. Cuando cocina registra la
        producción, manda la cantidad real producida.
      </p>
    </div>
  );
}
