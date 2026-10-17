import { useCallback, useEffect, useState } from 'react';
import { useOutletContext } from 'react-router';
import { api, mensajeError, soles } from '../../lib/api';
import { obtenerSocket } from '../../lib/socket';
import { CORTES, textoCorte } from '../../context/CarritoContext';
import { Aviso, Boton, Insignia, Tarjeta } from '../../components/ui';
import { useImpresion } from '../../components/Impresion';
import { TicketComprobante } from '../../components/Tickets';
import FormularioPago, { aPagoApi, erroresParte, parteNueva } from './FormularioPago';

const c = (n) => Math.round(Number(n || 0) * 100);

// Venta para llevar en caja: productos del día, cobro e impresión, y entrega cuando cocina termina
export default function Mostrador() {
  const { sesion, negocio } = useOutletContext();
  const [catalogo, setCatalogo] = useState([]);
  const [lineas, setLineas] = useState([]);
  const [parte, setParte] = useState(parteNueva());
  const [pendientes, setPendientes] = useState([]);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [enviando, setEnviando] = useState(false);
  const { imprimir, zona } = useImpresion();

  const cargarCatalogo = useCallback(() => {
    api.get('/catalogo').then(({ data }) => setCatalogo(data.categorias.flatMap((cat) => cat.productos).filter((p) => p.estado !== 'ENCARGO')));
  }, []);
  const cargarPendientes = useCallback(() => {
    api.get('/caja/mostrador').then(({ data }) => setPendientes(data));
  }, []);

  useEffect(() => {
    cargarCatalogo();
    cargarPendientes();
    const socket = obtenerSocket();
    socket.on('stock:actualizado', cargarCatalogo);
    ['mostrador:listo', 'caja:actualizada', 'comanda:actualizada'].forEach((e) => socket.on(e, cargarPendientes));
    return () => {
      socket.off('stock:actualizado', cargarCatalogo);
      ['mostrador:listo', 'caja:actualizada', 'comanda:actualizada'].forEach((e) => socket.off(e, cargarPendientes));
    };
  }, [cargarCatalogo, cargarPendientes]);

  const total = lineas.reduce((t, l) => t + c(l.producto.precio) * l.cantidad, 0) / 100;
  useEffect(() => setParte((p) => ({ ...p, monto: total })), [total]);
  const enLineas = (id) => lineas.filter((l) => l.producto.id === id).reduce((t, l) => t + l.cantidad, 0);

  function agregar(p) {
    if (p.estado !== 'DISPONIBLE' || p.disponible - enLineas(p.id) <= 0) return;
    setAviso('');
    setLineas((ls) => {
      const existente = ls.find((l) => l.producto.id === p.id && !l.corte);
      if (existente) return ls.map((l) => (l === existente ? { ...l, cantidad: l.cantidad + 1 } : l));
      return [...ls, { clave: `${p.id}-${Date.now()}`, producto: p, cantidad: 1, corte: null }];
    });
  }
  const cambiar = (clave, cambios) => setLineas((ls) => ls.map((l) => (l.clave === clave ? { ...l, ...cambios } : l)).filter((l) => l.cantidad > 0));

  async function cobrar() {
    setError('');
    const problema = erroresParte(parte);
    if (problema) return setError(problema);
    setEnviando(true);
    try {
      const { data } = await api.post('/caja/mostrador', {
        items: lineas.map((l) => ({ productoId: l.producto.id, cantidad: l.cantidad, corte: l.corte })),
        pagos: [aPagoApi({ ...parte, monto: total })],
      });
      const t = data.emitidos[0];
      imprimir(
        <TicketComprobante
          comprobante={t.comprobante}
          pago={{ ...t.pago, recibido: t.pago.vuelto != null ? t.pago.monto + t.pago.vuelto : null }}
          detalle={lineas.map((l) => ({ nombre: l.producto.nombre, cantidad: l.cantidad, subtotal: (c(l.producto.precio) * l.cantidad) / 100 }))}
          referencia={`Para llevar · ${data.codigo}`}
          negocio={negocio}
        />,
      );
      setAviso(`Venta registrada${t.pago.vuelto > 0 ? ` · vuelto ${soles(t.pago.vuelto)}` : ''}. La comanda ya está en cocina.`);
      setLineas([]);
      setParte(parteNueva());
      cargarPendientes();
    } catch (e) {
      setError(mensajeError(e));
      cargarCatalogo();
    } finally {
      setEnviando(false);
    }
  }

  async function entregar(codigo) {
    try {
      await api.post(`/caja/mostrador/${codigo}/entregar`);
      cargarPendientes();
    } catch (e) {
      setError(mensajeError(e));
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
      {zona}
      <section className="space-y-3">
        <h1 className="text-2xl">Venta para llevar</h1>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
          {catalogo.map((p) => {
            const quedan = p.estado === 'DISPONIBLE' ? p.disponible - enLineas(p.id) : 0;
            return (
              <button key={p.id} onClick={() => agregar(p)} disabled={quedan <= 0} className="flex min-h-20 flex-col rounded-sm border-2 border-stone-200 bg-white p-2.5 text-left active:scale-95 disabled:opacity-40">
                <span className="text-sm leading-tight font-medium">{p.nombre}</span>
                <span className="mt-auto flex w-full justify-between pt-1 text-xs">
                  <span>{soles(p.precio)}</span>
                  <span className={quedan <= 0 ? 'text-red-700' : 'text-emerald-700'}>{p.estado === 'SIN_REGISTRO' ? 'Sin stock' : quedan <= 0 ? 'Agotado' : `Quedan ${quedan}`}</span>
                </span>
              </button>
            );
          })}
        </div>

        {pendientes.length > 0 && (
          <Tarjeta>
            <h2 className="text-lg">Pedidos para llevar en cocina</h2>
            <ul className="mt-2 divide-y divide-stone-100">
              {pendientes.map((p) => {
                const lista = p.comandas.every((cm) => ['LISTA', 'ENTREGADA', 'ANULADA'].includes(cm.estado));
                return (
                  <li key={p.codigo} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                    <span className="font-medium">#{p.comandas[0]?.numero}</span>
                    <span className="flex-1 text-stone-600">{p.items.map((i) => `${i.cantidad} ${i.nombre}`).join(', ')}</span>
                    {lista ? (
                      <Boton tamano="sm" variante="primario" onClick={() => entregar(p.codigo)}>
                        Entregar
                      </Boton>
                    ) : (
                      <Insignia color="ambar">En cocina</Insignia>
                    )}
                  </li>
                );
              })}
            </ul>
          </Tarjeta>
        )}
      </section>

      <aside className="space-y-3 lg:sticky lg:top-20 lg:self-start">
        <Tarjeta>
          <h2 className="text-lg">Pedido</h2>
          {lineas.length === 0 ? (
            <p className="mt-2 text-sm text-stone-500">Toca los productos para agregarlos.</p>
          ) : (
            <ul className="mt-2 space-y-2">
              {lineas.map((l) => (
                <li key={l.clave} className="rounded-sm bg-mist p-2 text-sm">
                  <div className="flex items-center gap-2">
                    <span className="flex-1 font-medium">{l.producto.nombre}</span>
                    <button className="grid h-10 w-10 place-items-center rounded-sm border border-steel hover:bg-mist active:bg-porcelain" onClick={() => cambiar(l.clave, { cantidad: l.cantidad - 1 })} aria-label={`Quitar uno de ${l.producto.nombre}`}>
                      −
                    </button>
                    <span className="w-5 text-center">{l.cantidad}</span>
                    <button
                      className="grid h-10 w-10 place-items-center rounded-sm border border-steel hover:bg-mist active:bg-porcelain disabled:opacity-30"
                      disabled={l.producto.disponible - enLineas(l.producto.id) <= 0}
                      onClick={() => cambiar(l.clave, { cantidad: l.cantidad + 1 })}
                      aria-label={`Agregar uno de ${l.producto.nombre}`}
                    >
                      +
                    </button>
                    <span className="w-16 text-right">{soles((c(l.producto.precio) * l.cantidad) / 100)}</span>
                  </div>
                  {l.producto.admiteCorte && (
                    <select value={l.corte ?? ''} onChange={(e) => cambiar(l.clave, { corte: e.target.value || null })} className="mt-1 min-h-9 rounded-sm border border-steel bg-white px-2 py-1 text-xs" aria-label={`Corte de ${l.producto.nombre}`}>
                      <option value="">Sin preferencia de corte</option>
                      {CORTES.map((ct) => (
                        <option key={ct.valor} value={ct.valor}>
                          Corte: {textoCorte(ct.valor)}
                        </option>
                      ))}
                    </select>
                  )}
                </li>
              ))}
            </ul>
          )}
          <div className="mt-3 flex justify-between border-t border-stone-200 pt-3 text-xl font-semibold">
            <span>Total</span>
            <span>{soles(total)}</span>
          </div>
        </Tarjeta>

        {lineas.length > 0 && (
          <Tarjeta>
            <FormularioPago parte={{ ...parte, monto: total }} onChange={setParte} />
          </Tarjeta>
        )}
        {error && <Aviso tipo="error">{error}</Aviso>}
        {aviso && <Aviso tipo="exito">{aviso}</Aviso>}
        <Boton variante="primario" tamano="lg" className="w-full" disabled={!lineas.length || enviando || !sesion?.abierta} onClick={cobrar}>
          {enviando ? 'Cobrando…' : `Cobrar ${soles(total)} e imprimir`}
        </Boton>
      </aside>
    </div>
  );
}
