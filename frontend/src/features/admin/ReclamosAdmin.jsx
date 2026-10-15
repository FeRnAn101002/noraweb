import { useCallback, useEffect, useState } from 'react';
import { api, mensajeError, soles } from '../../lib/api';
import { fechaLarga } from '../../lib/fechas';
import { obtenerSocket } from '../../lib/socket';
import { Aviso, Boton, Campo, Insignia, Tarjeta, claseInput } from '../../components/ui';

const FILTROS = [
  { valor: 'PENDIENTE', texto: 'Pendientes' },
  { valor: 'RESPONDIDO', texto: 'Respondidos' },
  { valor: '', texto: 'Todos' },
];

function Plazo({ reclamo }) {
  if (reclamo.estado === 'RESPONDIDO') return <Insignia color="verde">Respondido</Insignia>;
  const n = reclamo.diasHabilesRestantes;
  if (n < 0) return <Insignia color="rojo">Vencido hace {-n} día(s) hábil(es)</Insignia>;
  if (n === 0) return <Insignia color="rojo">Vence hoy</Insignia>;
  return <Insignia color={n <= 3 ? 'rojo' : n <= 7 ? 'ambar' : 'azul'}>Quedan {n} días hábiles</Insignia>;
}

function Dato({ etiqueta, children }) {
  return (
    <div>
      <dt className="text-xs text-stone-500">{etiqueta}</dt>
      <dd className="whitespace-pre-line">{children}</dd>
    </div>
  );
}

function Reclamo({ reclamo, onRespondido }) {
  const [abierto, setAbierto] = useState(reclamo.estado === 'PENDIENTE' && reclamo.diasHabilesRestantes <= 3);
  const [respuesta, setRespuesta] = useState('');
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);

  async function responder(e) {
    e.preventDefault();
    if (respuesta.trim().length < 20) return setError('Escribe una respuesta de al menos 20 caracteres');
    setEnviando(true);
    try {
      const { data } = await api.post(`/admin/reclamos/${reclamo.id}/respuesta`, { respuesta });
      onRespondido(data);
    } catch (err) {
      setError(mensajeError(err));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <li className="p-4">
      <button className="flex w-full flex-wrap items-center gap-3 text-left" onClick={() => setAbierto((a) => !a)} aria-expanded={abierto}>
        <span className="font-mono font-medium">{reclamo.codigo}</span>
        <Insignia color={reclamo.tipo === 'RECLAMO' ? 'violeta' : 'stone'}>{reclamo.tipo === 'RECLAMO' ? 'Reclamo' : 'Queja'}</Insignia>
        <span className="min-w-40 flex-1 truncate text-stone-600">{reclamo.nombres}</span>
        <span className="text-sm text-stone-500">{new Date(reclamo.createdAt).toLocaleDateString('es-PE')}</span>
        <Plazo reclamo={reclamo} />
      </button>

      {abierto && (
        <div className="mt-4 space-y-4">
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <Dato etiqueta="Consumidor">
              {reclamo.nombres} · {reclamo.docTipo} {reclamo.docNumero}
              {reclamo.menorEdad && ` · menor de edad (apoderado: ${reclamo.apoderado})`}
            </Dato>
            <Dato etiqueta="Contacto">
              {reclamo.email}
              {reclamo.telefono && ` · ${reclamo.telefono}`}
            </Dato>
            <Dato etiqueta="Domicilio">{reclamo.domicilio}</Dato>
            <Dato etiqueta="Respuesta por">{reclamo.respuestaPor === 'CORREO' ? 'Correo electrónico' : 'Carta al domicilio'}</Dato>
            <Dato etiqueta="Bien contratado">
              {reclamo.bienTipo === 'PRODUCTO' ? 'Producto' : 'Servicio'}: {reclamo.bienDescripcion}
              {reclamo.montoReclamado != null && ` · ${soles(reclamo.montoReclamado)}`}
              {reclamo.numeroPedido && ` · pedido ${reclamo.numeroPedido}`}
            </Dato>
            <Dato etiqueta="Fecha límite de respuesta">{fechaLarga(reclamo.fechaLimite)}</Dato>
            <div className="sm:col-span-2">
              <Dato etiqueta="Detalle">{reclamo.detalle}</Dato>
            </div>
            <div className="sm:col-span-2">
              <Dato etiqueta="Pedido del consumidor">{reclamo.pedidoCliente}</Dato>
            </div>
          </dl>

          {reclamo.estado === 'RESPONDIDO' ? (
            <div className="rounded-lg bg-emerald-50 p-3 text-sm">
              <p className="text-xs text-emerald-800">
                Respondido por {reclamo.respondidoPor} el {new Date(reclamo.respondidoAt).toLocaleString('es-PE')}
              </p>
              <p className="mt-1 whitespace-pre-line text-emerald-950">{reclamo.respuesta}</p>
            </div>
          ) : (
            <form onSubmit={responder} className="space-y-3" noValidate>
              <Campo etiqueta="Observaciones y acciones adoptadas por el proveedor" error={error}>
                <textarea
                  rows={5}
                  value={respuesta}
                  onChange={(e) => {
                    setRespuesta(e.target.value);
                    setError('');
                  }}
                  className={claseInput}
                  placeholder="Explica qué pasó y qué solución ofreces (devolución, cambio, mejora en la atención…)."
                />
              </Campo>
              <div className="flex flex-wrap items-center gap-3">
                <Boton variante="primario" disabled={enviando}>
                  {enviando ? 'Enviando…' : reclamo.respuestaPor === 'CORREO' ? 'Responder por correo' : 'Registrar respuesta'}
                </Boton>
                {reclamo.respuestaPor === 'DOMICILIO' && (
                  <span className="text-sm text-stone-600">El consumidor pidió la respuesta por carta: imprímela y envíala a su domicilio.</span>
                )}
              </div>
            </form>
          )}
        </div>
      )}
    </li>
  );
}

export default function ReclamosAdmin() {
  const [filtro, setFiltro] = useState('PENDIENTE');
  const [reclamos, setReclamos] = useState(null);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');

  const cargar = useCallback(() => {
    api
      .get('/admin/reclamos', { params: filtro ? { estado: filtro } : {} })
      .then(({ data }) => setReclamos(data))
      .catch((e) => setError(mensajeError(e)));
  }, [filtro]);

  useEffect(() => {
    cargar();
    const socket = obtenerSocket();
    socket.on('reclamo:nuevo', cargar);
    return () => socket.off('reclamo:nuevo', cargar);
  }, [cargar]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Libro de Reclamaciones</h1>
          <p className="text-sm text-stone-600">Plazo legal: 15 días hábiles improrrogables para responder reclamos y quejas.</p>
        </div>
        <div className="flex gap-1 rounded-lg bg-stone-100 p-1 text-sm">
          {FILTROS.map((f) => (
            <button
              key={f.texto}
              onClick={() => setFiltro(f.valor)}
              aria-pressed={filtro === f.valor}
              className={`rounded-md px-3 py-1.5 ${filtro === f.valor ? 'bg-white font-medium shadow-sm' : 'text-stone-600'}`}
            >
              {f.texto}
            </button>
          ))}
        </div>
      </div>

      {error && <Aviso tipo="error">{error}</Aviso>}
      {aviso && <Aviso tipo="exito">{aviso}</Aviso>}

      <Tarjeta className="p-0 sm:p-0">
        {!reclamos ? (
          <p className="p-6 text-stone-500">Cargando…</p>
        ) : reclamos.length === 0 ? (
          <p className="p-8 text-center text-stone-500">{filtro === 'PENDIENTE' ? 'No hay reclamos pendientes.' : 'No hay reclamos.'}</p>
        ) : (
          <ul className="divide-y divide-stone-100">
            {reclamos.map((r) => (
              <Reclamo
                key={`${r.id}-${r.estado}`}
                reclamo={r}
                onRespondido={(data) => {
                  setAviso(
                    data.respuestaPor === 'CORREO'
                      ? data.correoEnviado
                        ? `Respuesta de ${data.codigo} enviada a ${data.email}`
                        : `Respuesta de ${data.codigo} guardada, pero el correo no se pudo enviar. Revisa la configuración de correo.`
                      : `Respuesta de ${data.codigo} registrada. Recuerda enviar la carta al domicilio.`,
                  );
                  cargar();
                }}
              />
            ))}
          </ul>
        )}
      </Tarjeta>
    </div>
  );
}
