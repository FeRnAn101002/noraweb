import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { api, mensajeError, soles } from '../../lib/api';
import { obtenerSocket } from '../../lib/socket';
import { minutosDesde } from '../../lib/avisos';
import { CORTES, textoCorte } from '../../context/CarritoContext';
import { Aviso, Boton, Campo, Insignia, claseInput } from '../../components/ui';
import AvisosSalon from './AvisosSalon';

const ESTADO_COMANDA = {
  NUEVA: { texto: 'En cola', color: 'ambar' },
  EN_PREPARACION: { texto: 'Preparando', color: 'azul' },
  LISTA: { texto: 'Lista para servir', color: 'verde' },
  ENTREGADA: { texto: 'Servida', color: 'stone' },
  ANULADA: { texto: 'Anulada', color: 'rojo' },
};

function Modal({ titulo, children, onCerrar }) {
  return (
    <div className="fixed inset-0 z-30 flex items-end justify-center bg-black/40 sm:items-center" role="dialog" aria-modal="true" aria-label={titulo} onClick={onCerrar}>
      <div className="w-full max-w-md rounded-t-2xl bg-white p-5 sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-semibold">{titulo}</h2>
        {children}
      </div>
    </div>
  );
}

function SelectorCorte({ valor, onChange }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {[{ valor: null, texto: 'Sin preferencia' }, ...CORTES].map((c) => (
        <button
          key={c.texto}
          type="button"
          onClick={() => onChange(c.valor)}
          aria-pressed={valor === c.valor}
          className={`rounded-full border px-3 py-1 text-xs ${valor === c.valor ? 'border-choclo-600 bg-choclo-600 text-white' : 'border-stone-300 bg-white'}`}
        >
          {c.texto}
        </button>
      ))}
    </div>
  );
}

// RF12: anular con motivo (total o parcial)
function ModalAnular({ item, onListo, onCerrar }) {
  const [cantidad, setCantidad] = useState(item.cantidad);
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState('');
  async function anular(e) {
    e.preventDefault();
    if (motivo.trim().length < 3) return setError('Indica el motivo');
    try {
      const { data } = await api.post(`/salon/items/${item.id}/anular`, { cantidad, motivo });
      onListo(data, data.stockDevuelto ? 'Anulado. El producto volvió al stock.' : 'Anulado. Cocina ya lo había empezado: no vuelve al stock.');
    } catch (err) {
      setError(mensajeError(err));
    }
  }
  return (
    <Modal titulo={`Anular ${item.nombre}`} onCerrar={onCerrar}>
      <form onSubmit={anular} className="mt-3 space-y-3" noValidate>
        {item.cantidad > 1 && (
          <Campo etiqueta={`Cantidad a anular (de ${item.cantidad})`}>
            <input type="number" min={1} max={item.cantidad} value={cantidad} onChange={(e) => setCantidad(Math.min(item.cantidad, Math.max(1, Number(e.target.value))))} className={claseInput} />
          </Campo>
        )}
        <Campo etiqueta="Motivo" error={error}>
          <input
            autoFocus
            value={motivo}
            onChange={(e) => {
              setMotivo(e.target.value);
              setError('');
            }}
            className={claseInput}
            placeholder="El cliente cambió de opinión"
          />
        </Campo>
        <div className="flex gap-2">
          <Boton variante="peligro" tamano="lg">
            Anular
          </Boton>
          <Boton type="button" variante="fantasma" tamano="lg" onClick={onCerrar}>
            Cancelar
          </Boton>
        </div>
      </form>
    </Modal>
  );
}

function ModalEditar({ item, onListo, onCerrar }) {
  const [corte, setCorte] = useState(item.corte);
  const [nota, setNota] = useState(item.nota ?? '');
  const [motivo, setMotivo] = useState('Pedido del cliente');
  const [error, setError] = useState('');
  async function guardar(e) {
    e.preventDefault();
    try {
      const { data } = await api.patch(`/salon/items/${item.id}`, { corte, nota, motivo });
      onListo(data, 'Cambio enviado a cocina');
    } catch (err) {
      setError(mensajeError(err));
    }
  }
  return (
    <Modal titulo={`Cambiar ${item.nombre}`} onCerrar={onCerrar}>
      <form onSubmit={guardar} className="mt-3 space-y-3" noValidate>
        {item.admiteCorte && <SelectorCorte valor={corte} onChange={setCorte} />}
        <Campo etiqueta="Nota para cocina">
          <input value={nota} onChange={(e) => setNota(e.target.value)} maxLength={160} className={claseInput} />
        </Campo>
        <Campo etiqueta="Motivo del cambio" error={error}>
          <input value={motivo} onChange={(e) => setMotivo(e.target.value)} className={claseInput} />
        </Campo>
        <div className="flex gap-2">
          <Boton variante="primario" tamano="lg">
            Guardar
          </Boton>
          <Boton type="button" variante="fantasma" tamano="lg" onClick={onCerrar}>
            Cancelar
          </Boton>
        </div>
      </form>
    </Modal>
  );
}

function ModalMesas({ titulo, pedido, multiple, onElegir, onCerrar }) {
  const [mesas, setMesas] = useState(null);
  const [elegidas, setElegidas] = useState([]);
  useEffect(() => {
    api.get('/salon/mesas').then(({ data }) => setMesas(data.filter((m) => m.estado === 'LIBRE' || m.pedido?.codigo === pedido.codigo)));
  }, [pedido.codigo]);
  return (
    <Modal titulo={titulo} onCerrar={onCerrar}>
      {!mesas ? (
        <p className="mt-3 text-stone-500">Cargando…</p>
      ) : (
        <>
          <div className="mt-3 grid grid-cols-4 gap-2">
            {mesas
              .filter((m) => m.estado === 'LIBRE')
              .map((m) => (
                <button
                  key={m.id}
                  onClick={() => (multiple ? setElegidas((e) => (e.includes(m.id) ? e.filter((x) => x !== m.id) : [...e, m.id])) : onElegir([m.id]))}
                  aria-pressed={elegidas.includes(m.id)}
                  className={`rounded-lg border-2 py-3 text-lg font-bold ${elegidas.includes(m.id) ? 'border-choclo-600 bg-choclo-50' : 'border-stone-300'}`}
                >
                  {m.numero}
                </button>
              ))}
          </div>
          {mesas.every((m) => m.estado !== 'LIBRE') && <p className="mt-3 text-stone-500">No hay mesas libres.</p>}
          {multiple && (
            <Boton variante="primario" className="mt-4 w-full" disabled={!elegidas.length} onClick={() => onElegir(elegidas)}>
              {elegidas.length ? `Mover a ${elegidas.length} mesa${elegidas.length > 1 ? 's' : ''}` : 'Elige las mesas'}
            </Boton>
          )}
        </>
      )}
    </Modal>
  );
}

// CU08: pedido de una mesa desde el celular del mozo
export default function PedidoSalon() {
  const { codigo } = useParams();
  const navigate = useNavigate();
  const [pedido, setPedido] = useState(null);
  const [catalogo, setCatalogo] = useState([]);
  const [categoria, setCategoria] = useState(null);
  const [ronda, setRonda] = useState([]); // [{ clave, producto, cantidad, corte, nota }]
  const [modal, setModal] = useState(null);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [enviando, setEnviando] = useState(false);

  const cargar = useCallback(() => {
    api
      .get(`/salon/pedidos/${codigo}`)
      .then(({ data }) => setPedido(data))
      .catch((e) => setError(mensajeError(e)));
  }, [codigo]);
  const cargarCatalogo = useCallback(() => {
    api.get('/catalogo').then(({ data }) => {
      setCatalogo(data.categorias.map((c) => ({ ...c, productos: c.productos.filter((p) => p.estado !== 'ENCARGO') })).filter((c) => c.productos.length));
    });
  }, []);

  useEffect(() => {
    cargar();
    cargarCatalogo();
    const socket = obtenerSocket();
    const alCambiar = (d) => d?.pedido === codigo && cargar();
    socket.on('mesa:actualizada', alCambiar);
    socket.on('comanda:lista', alCambiar);
    socket.on('stock:actualizado', cargarCatalogo);
    return () => {
      socket.off('mesa:actualizada', alCambiar);
      socket.off('comanda:lista', alCambiar);
      socket.off('stock:actualizado', cargarCatalogo);
    };
  }, [codigo, cargar, cargarCatalogo]);

  const enRonda = (productoId) => ronda.filter((l) => l.producto.id === productoId).reduce((t, l) => t + l.cantidad, 0);
  const totalRonda = ronda.reduce((t, l) => t + l.producto.precio * l.cantidad, 0);
  const categoriaActiva = categoria ?? catalogo[0]?.id;
  const productos = useMemo(() => catalogo.find((c) => c.id === categoriaActiva)?.productos ?? [], [catalogo, categoriaActiva]);

  function agregar(producto) {
    if (producto.estado !== 'DISPONIBLE' || producto.disponible - enRonda(producto.id) <= 0) return;
    setRonda((r) => {
      // Sin corte se suma a la línea existente; con corte cada línea puede tener uno distinto
      const existente = r.find((l) => l.producto.id === producto.id && l.corte === null && !l.nota);
      if (existente) return r.map((l) => (l === existente ? { ...l, cantidad: l.cantidad + 1 } : l));
      return [...r, { clave: `${producto.id}-${Date.now()}`, producto, cantidad: 1, corte: null, nota: '' }];
    });
  }
  const cambiarLinea = (clave, cambios) => setRonda((r) => r.map((l) => (l.clave === clave ? { ...l, ...cambios } : l)).filter((l) => l.cantidad > 0));

  async function enviar() {
    setEnviando(true);
    setError('');
    try {
      const { data } = await api.post(`/salon/pedidos/${codigo}/comandas`, {
        items: ronda.map((l) => ({ productoId: l.producto.id, cantidad: l.cantidad, corte: l.corte, nota: l.nota.trim() || null })),
      });
      setPedido(data);
      setRonda([]);
      setAviso(`Comanda #${data.comandas.at(-1).numero} enviada a cocina`);
    } catch (e) {
      setError(mensajeError(e));
      cargarCatalogo();
    } finally {
      setEnviando(false);
    }
  }

  async function accion(peticion, mensaje) {
    setError('');
    try {
      const { data } = await peticion();
      if (data) setPedido(data);
      setAviso(mensaje);
      setModal(null);
    } catch (e) {
      setError(mensajeError(e));
      setModal(null);
    }
  }

  if (!pedido) return error ? <Aviso tipo="error">{error}</Aviso> : <p className="text-stone-500">Cargando mesa…</p>;
  const tieneConsumo = pedido.comandas.some((c) => c.items.some((i) => !i.anulado));

  return (
    <div className="space-y-4 pb-28">
      <AvisosSalon />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <Link to="/mozo" className="text-sm text-choclo-700">
            ← Mesas
          </Link>
          <h1 className="text-2xl font-semibold">Mesa {pedido.mesas.join(' + ')}</h1>
          <p className="text-sm text-stone-600">
            {pedido.mozo?.nombres} · hace {minutosDesde(pedido.createdAt)} min · {pedido.codigo}
          </p>
        </div>
        <div className="text-right">
          <p className="text-sm text-stone-500">Consumo</p>
          <p className="text-2xl font-semibold">{soles(pedido.total)}</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <Boton tamano="sm" onClick={() => setModal({ tipo: 'unir' })}>
          Unir mesa
        </Boton>
        <Boton tamano="sm" onClick={() => setModal({ tipo: 'mover' })}>
          Cambiar de mesa
        </Boton>
        {tieneConsumo ? (
          <Boton tamano="sm" variante={pedido.cuentaSolicitadaAt ? 'secundario' : 'primario'} onClick={() => accion(() => api.post(`/salon/pedidos/${codigo}/cuenta`), 'Caja ya sabe que esta mesa pidió la cuenta')}>
            {pedido.cuentaSolicitadaAt ? 'Cuenta pedida ✓' : 'Pedir la cuenta'}
          </Boton>
        ) : (
          <Boton
            tamano="sm"
            variante="peligro"
            onClick={async () => {
              try {
                await api.post(`/salon/pedidos/${codigo}/liberar`);
                navigate('/mozo');
              } catch (e) {
                setError(mensajeError(e));
              }
            }}
          >
            Liberar mesa
          </Boton>
        )}
        {pedido.mesas.length > 1 && (
          <Boton tamano="sm" variante="fantasma" onClick={() => setModal({ tipo: 'separar' })}>
            Separar mesa
          </Boton>
        )}
      </div>

      {error && <Aviso tipo="error">{error}</Aviso>}
      {aviso && <Aviso tipo="exito">{aviso}</Aviso>}

      {/* Productos */}
      <section className="rounded-xl border border-stone-200 bg-white p-3">
        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-2">
          {catalogo.map((c) => (
            <button
              key={c.id}
              onClick={() => setCategoria(c.id)}
              aria-pressed={categoriaActiva === c.id}
              className={`shrink-0 rounded-full px-3 py-1.5 text-sm whitespace-nowrap ${categoriaActiva === c.id ? 'bg-stone-900 text-white' : 'bg-stone-100'}`}
            >
              {c.nombre}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {productos.map((p) => {
            const quedan = p.estado === 'DISPONIBLE' ? p.disponible - enRonda(p.id) : 0;
            return (
              <button
                key={p.id}
                onClick={() => agregar(p)}
                disabled={quedan <= 0}
                className="flex min-h-20 flex-col rounded-lg border-2 border-stone-200 p-2.5 text-left active:scale-95 disabled:opacity-40"
              >
                <span className="text-sm leading-tight font-medium">{p.nombre}</span>
                <span className="mt-auto flex w-full items-center justify-between pt-1 text-xs">
                  <span>{soles(p.precio)}</span>
                  <span className={quedan <= 0 ? 'text-red-700' : 'text-emerald-700'}>
                    {p.estado === 'SIN_REGISTRO' ? 'Sin stock registrado' : quedan <= 0 ? 'Agotado' : `Quedan ${quedan}`}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Ronda en preparación */}
      {ronda.length > 0 && (
        <section className="space-y-2 rounded-xl border-2 border-choclo-500 bg-choclo-50 p-3">
          <h2 className="font-semibold">Nueva ronda</h2>
          {ronda.map((l) => (
            <div key={l.clave} className="space-y-2 rounded-lg bg-white p-2.5">
              <div className="flex items-center gap-2">
                <span className="flex-1 font-medium">{l.producto.nombre}</span>
                <Boton className="w-10 px-0" onClick={() => cambiarLinea(l.clave, { cantidad: l.cantidad - 1 })} aria-label={`Quitar uno de ${l.producto.nombre}`}>
                  −
                </Boton>
                <span className="w-6 text-center font-semibold">{l.cantidad}</span>
                <Boton className="w-10 px-0" disabled={l.producto.disponible - enRonda(l.producto.id) <= 0} onClick={() => cambiarLinea(l.clave, { cantidad: l.cantidad + 1 })} aria-label={`Agregar uno de ${l.producto.nombre}`}>
                  +
                </Boton>
              </div>
              {l.producto.admiteCorte && <SelectorCorte valor={l.corte} onChange={(corte) => cambiarLinea(l.clave, { corte })} />}
              <input value={l.nota} onChange={(e) => cambiarLinea(l.clave, { nota: e.target.value })} maxLength={160} placeholder="Nota para cocina" className={`${claseInput} py-1.5 text-sm`} aria-label={`Nota para ${l.producto.nombre}`} />
            </div>
          ))}
        </section>
      )}

      {/* Lo enviado */}
      {pedido.comandas.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-semibold">Enviado a cocina</h2>
          {[...pedido.comandas].reverse().map((c) => {
            const estado = ESTADO_COMANDA[c.estado];
            return (
              <div key={c.id} className={`rounded-xl border bg-white p-3 ${c.estado === 'LISTA' ? 'border-emerald-500' : 'border-stone-200'}`}>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="font-medium">Comanda #{c.numero}</span>
                  <Insignia color={estado.color}>{estado.texto}</Insignia>
                </div>
                <ul className="divide-y divide-stone-100 text-sm">
                  {c.items.map((i) => (
                    <li key={i.id} className={`flex flex-wrap items-center gap-2 py-1.5 ${i.anulado ? 'text-stone-400 line-through' : ''}`}>
                      <span className="flex-1">
                        {i.cantidad} × {i.nombre}
                        {i.corte && <span className="text-choclo-700"> · {textoCorte(i.corte).toLowerCase()}</span>}
                        {i.nota && <span className="block text-xs text-stone-500">“{i.nota}”</span>}
                      </span>
                      {!i.anulado && (
                        <span className="flex gap-1">
                          {c.estado === 'NUEVA' && (
                            <Boton tamano="sm" variante="fantasma" onClick={() => setModal({ tipo: 'editar', item: i })}>
                              Cambiar
                            </Boton>
                          )}
                          <Boton tamano="sm" variante="fantasma" className="text-red-700" onClick={() => setModal({ tipo: 'anular', item: i })}>
                            Anular
                          </Boton>
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
                {c.estado === 'LISTA' && (
                  <Boton variante="primario" className="mt-2 w-full" onClick={() => accion(() => api.post(`/salon/comandas/${c.id}/servida`), `Comanda #${c.numero} servida`)}>
                    Marcar como servida
                  </Boton>
                )}
              </div>
            );
          })}
        </section>
      )}

      {ronda.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-stone-200 bg-white p-3">
          <Boton variante="primario" tamano="lg" className="mx-auto flex w-full max-w-6xl" disabled={enviando} onClick={enviar}>
            {enviando ? 'Enviando…' : `Enviar a cocina (${ronda.reduce((t, l) => t + l.cantidad, 0)}) · ${soles(totalRonda)}`}
          </Boton>
        </div>
      )}

      {modal?.tipo === 'anular' && <ModalAnular item={modal.item} onCerrar={() => setModal(null)} onListo={(data, msg) => { setPedido(data); setAviso(msg); setModal(null); cargarCatalogo(); }} />}
      {modal?.tipo === 'editar' && <ModalEditar item={modal.item} onCerrar={() => setModal(null)} onListo={(data, msg) => { setPedido(data); setAviso(msg); setModal(null); }} />}
      {modal?.tipo === 'unir' && (
        <ModalMesas titulo="Unir otra mesa" pedido={pedido} onCerrar={() => setModal(null)} onElegir={([mesaId]) => accion(() => api.post(`/salon/pedidos/${codigo}/mesas`, { mesaId }), 'Mesa unida: comparten una sola cuenta')} />
      )}
      {modal?.tipo === 'mover' && (
        <ModalMesas titulo="Mover a otra(s) mesa(s)" pedido={pedido} multiple onCerrar={() => setModal(null)} onElegir={(mesaIds) => accion(() => api.post(`/salon/pedidos/${codigo}/mover`, { mesaIds }), 'Mesa cambiada')} />
      )}
      {modal?.tipo === 'separar' && (
        <Modal titulo="¿Qué mesa se separa?" onCerrar={() => setModal(null)}>
          <SepararMesa pedido={pedido} onSeparar={(mesaId) => accion(() => api.delete(`/salon/pedidos/${codigo}/mesas/${mesaId}`), 'Mesa separada y libre')} />
        </Modal>
      )}
    </div>
  );
}

function SepararMesa({ pedido, onSeparar }) {
  const [mesas, setMesas] = useState([]);
  useEffect(() => {
    api.get('/salon/mesas').then(({ data }) => setMesas(data.filter((m) => m.pedido?.codigo === pedido.codigo)));
  }, [pedido.codigo]);
  return (
    <div className="mt-3 grid grid-cols-4 gap-2">
      {mesas.map((m) => (
        <button key={m.id} onClick={() => onSeparar(m.id)} className="rounded-lg border-2 border-stone-300 py-3 text-lg font-bold">
          {m.numero}
        </button>
      ))}
    </div>
  );
}
