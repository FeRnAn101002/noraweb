import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router';
import { api, mensajeError, soles } from '../lib/api';
import { fechaLarga } from '../lib/fechas';
import { textoCorte, useCarrito } from '../context/CarritoContext';
import { useAuth } from '../context/AuthContext';
import { useCatalogo } from '../lib/useCatalogo';
import { Aviso, Boton, Campo, Tarjeta, claseInput, erroresPorCampo, useEnfocarError } from '../components/ui';

// CU04: elegir hora de recojo, datos de comprobante y confirmar para pagar
export default function Checkout() {
  const carrito = useCarrito();
  const { usuario } = useAuth();
  const navigate = useNavigate();
  const [horarios, setHorarios] = useState(null);
  const [hora, setHora] = useState('');
  const [comprobante, setComprobante] = useState({ tipo: 'BOLETA', docNumero: '', ruc: '', razonSocial: '', direccion: '' });
  const [nota, setNota] = useState('');
  const [acepta, setAcepta] = useState(false);
  const [errores, setErrores] = useState({});
  useEnfocarError(errores);
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const creado = useRef(false);
  // RN04: si algún producto es "A pedido" para ese día, el pedido se envía como solicitud y se paga al aprobarse
  const { catalogo } = useCatalogo(carrito.fecha);
  const productos = catalogo?.categorias.flatMap((c) => c.productos) ?? [];
  const esSolicitud = carrito.items.some((i) => productos.find((p) => p.id === i.productoId)?.estado === 'A_PEDIDO');

  useEffect(() => {
    setHora('');
    api
      .get('/pedidos/horarios', { params: { fecha: carrito.fecha } })
      .then(({ data }) => setHorarios(data))
      .catch((e) => setError(mensajeError(e)));
  }, [carrito.fecha]);

  // Tras crear el pedido el carrito se vacía: no redirigir al carrito en ese momento
  if (carrito.items.length === 0 && !creado.current) return <Navigate to="/carrito" replace />;
  if (usuario && usuario.rol !== 'CLIENTE' && usuario.rol !== 'ADMIN') {
    return <Aviso tipo="alerta">Los pedidos web se hacen con una cuenta de cliente. Cierra sesión del personal para continuar.</Aviso>;
  }

  const poner = (campo, valor) => {
    setComprobante((c) => ({ ...c, [campo]: valor }));
    setErrores((e) => ({ ...e, [`comprobante.${campo}`]: undefined }));
  };

  async function confirmar(e) {
    e.preventDefault();
    const nuevos = {};
    if (!hora) nuevos.hora = 'Elige una hora de recojo';
    if (comprobante.tipo === 'BOLETA' && comprobante.docNumero && !/^\d{8,12}$/.test(comprobante.docNumero)) {
      nuevos['comprobante.docNumero'] = 'DNI de 8 dígitos (o CE de hasta 12)';
    }
    if (comprobante.tipo === 'FACTURA') {
      if (!/^(10|20)\d{9}$/.test(comprobante.ruc)) nuevos['comprobante.ruc'] = 'RUC de 11 dígitos que empiece con 10 o 20';
      if (comprobante.razonSocial.trim().length < 3) nuevos['comprobante.razonSocial'] = 'Ingresa la razón social';
    }
    if (carrito.total >= 700 && comprobante.tipo === 'BOLETA' && !comprobante.docNumero) {
      nuevos['comprobante.docNumero'] = 'Para boletas desde S/ 700 se requiere DNI';
    }
    if (!acepta) nuevos.aceptaTerminos = 'Debes aceptar los términos y condiciones';
    if (Object.keys(nuevos).length) return setErrores(nuevos);

    const datosComprobante =
      comprobante.tipo === 'FACTURA'
        ? { tipo: 'FACTURA', ruc: comprobante.ruc, razonSocial: comprobante.razonSocial.trim(), direccion: comprobante.direccion.trim() || undefined }
        : { tipo: 'BOLETA', ...(comprobante.docNumero ? { docTipo: 'DNI', docNumero: comprobante.docNumero } : {}) };

    setEnviando(true);
    setError('');
    try {
      const { data } = await api.post('/pedidos', {
        fecha: carrito.fecha,
        hora,
        items: carrito.items.map((i) => ({ productoId: i.productoId, cantidad: i.cantidad, corte: i.corte, nota: i.nota })),
        comprobante: datosComprobante,
        nota: nota.trim() || null,
        aceptaTerminos: true,
      });
      creado.current = true;
      // Para otro día sin cupo el pedido queda como solicitud: se paga recién cuando el negocio lo aprueba
      if (data.pago) navigate(`/pagar/${data.pedido.codigo}`, { state: data });
      else navigate(`/pedidos/${data.pedido.codigo}`, { state: { solicitado: true } });
      carrito.vaciar();
    } catch (err) {
      setErrores(erroresPorCampo(err));
      setError(mensajeError(err));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={confirmar} className="mx-auto grid max-w-4xl gap-5 lg:grid-cols-[1fr_320px]" noValidate>
      <div className="space-y-5">
        <h1 className="text-4xl">Confirma tu pedido</h1>

        <Tarjeta>
          <h2 className="text-lg">1. Hora de recojo</h2>
          <p className="text-sm text-stone-600">
            {fechaLarga(carrito.fecha)} · Pachía ·{' '}
            <Link to="/pedir" className="text-ink underline">
              cambiar día
            </Link>
          </p>
          {!horarios && <p className="mt-3 text-stone-500">Cargando horarios…</p>}
          {horarios && horarios.horarios.length === 0 && (
            <Aviso tipo="alerta" className="mt-3">
              {horarios.motivo}
            </Aviso>
          )}
          <div className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-6">
            {horarios?.horarios.map((h) => (
              <button
                key={h}
                type="button"
                aria-pressed={hora === h}
                onClick={() => {
                  setHora(h);
                  setErrores((e) => ({ ...e, hora: undefined }));
                }}
                className={`min-h-11 rounded-sm border py-2 text-sm tabular-nums ${hora === h ? 'border-ink bg-ink font-medium text-white' : 'border-steel bg-white hover:bg-mist'}`}
              >
                {h}
              </button>
            ))}
          </div>
          {errores.hora && <p className="mt-2 text-xs text-red-700">{errores.hora}</p>}
        </Tarjeta>

        <Tarjeta>
          <h2 className="text-lg">2. Comprobante</h2>
          <div className="mt-2 flex gap-4 text-sm">
            {['BOLETA', 'FACTURA'].map((t) => (
              <label key={t} className="flex items-center gap-2">
                <input type="radio" checked={comprobante.tipo === t} onChange={() => poner('tipo', t)} />
                {t === 'BOLETA' ? 'Boleta' : 'Factura'}
              </label>
            ))}
          </div>
          {comprobante.tipo === 'BOLETA' ? (
            <Campo etiqueta="DNI (opcional)" className="mt-3 max-w-xs" error={errores['comprobante.docNumero']}>
              <input inputMode="numeric" maxLength={12} value={comprobante.docNumero} onChange={(e) => poner('docNumero', e.target.value)} className={claseInput} />
            </Campo>
          ) : (
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <Campo etiqueta="RUC" error={errores['comprobante.ruc']}>
                <input inputMode="numeric" maxLength={11} value={comprobante.ruc} onChange={(e) => poner('ruc', e.target.value)} className={claseInput} />
              </Campo>
              <Campo etiqueta="Razón social" error={errores['comprobante.razonSocial']}>
                <input value={comprobante.razonSocial} onChange={(e) => poner('razonSocial', e.target.value)} className={claseInput} />
              </Campo>
              <Campo etiqueta="Dirección fiscal (opcional)" className="sm:col-span-2">
                <input value={comprobante.direccion} onChange={(e) => poner('direccion', e.target.value)} className={claseInput} />
              </Campo>
            </div>
          )}
          <p className="mt-2 text-xs text-stone-500">Recibirás tu comprobante al recoger el pedido en caja.</p>
        </Tarjeta>

        <Tarjeta>
          <Campo etiqueta="Nota para el pedido (opcional)">
            <input value={nota} onChange={(e) => setNota(e.target.value)} maxLength={255} className={claseInput} placeholder="Lo recoge mi hermana Ana" />
          </Campo>
        </Tarjeta>
      </div>

      <aside className="space-y-3 lg:sticky lg:top-20 lg:self-start">
        <Tarjeta>
          <h2 className="text-lg">Resumen</h2>
          <ul className="mt-2 space-y-1 text-sm">
            {carrito.items.map((i) => (
              <li key={`${i.productoId}-${i.corte}-${i.nota}`} className="flex justify-between gap-2">
                <span>
                  {i.cantidad} × {i.nombre}
                  {i.corte && <span className="text-stone-500"> ({textoCorte(i.corte).toLowerCase()})</span>}
                </span>
                <span className="whitespace-nowrap">{soles(i.precio * i.cantidad)}</span>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex justify-between border-t border-stone-200 pt-3 text-lg font-semibold">
            <span>Total</span>
            <span>{soles(carrito.total)}</span>
          </div>
          <p className="text-xs text-stone-500">Incluye IGV. Pagas con Yape al número del negocio.</p>

          <label className="mt-4 flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              className="mt-1"
              checked={acepta}
              onChange={(e) => {
                setAcepta(e.target.checked);
                setErrores((er) => ({ ...er, aceptaTerminos: undefined }));
              }}
            />
            <span>
              Acepto los{' '}
              <Link to="/terminos" target="_blank" className="text-ink underline">
                términos y condiciones
              </Link>{' '}
              y la política de cancelación (hasta 2 horas antes del recojo).
            </span>
          </label>
          {errores.aceptaTerminos && <p className="mt-1 text-xs text-red-700">{errores.aceptaTerminos}</p>}
          {esSolicitud && (
            <Aviso tipo="info" className="mt-3">
              Para ese día tu pedido queda como <strong>solicitud</strong>: te avisamos apenas lo aprobemos y recién ahí lo pagas con Yape. No se cobra
              nada ahora.
            </Aviso>
          )}
          {error && (
            <Aviso tipo="error" className="mt-3">
              {error}
            </Aviso>
          )}
          <Boton variante="primario" tamano="lg" className="mt-4 w-full" disabled={enviando || horarios?.horarios.length === 0}>
            {enviando ? 'Enviando…' : esSolicitud ? `Enviar solicitud de ${soles(carrito.total)}` : `Ir a pagar ${soles(carrito.total)}`}
          </Boton>
        </Tarjeta>
      </aside>
    </form>
  );
}
