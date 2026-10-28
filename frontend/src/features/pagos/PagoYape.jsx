import { useState } from 'react';
import { api, mensajeError, soles } from '../../lib/api';
import { Aviso, Boton, Campo, claseInput, erroresPorCampo, useEnfocarError } from '../../components/ui';

function Copiar({ texto, etiqueta }) {
  const [copiado, setCopiado] = useState(false);
  async function copiar() {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      /* el navegador no permite copiar: el dato sigue visible */
    }
  }
  return (
    <button type="button" onClick={copiar} className="rounded-sm border border-stone-300 px-2 py-1 text-xs font-medium text-stone-700 hover:bg-mist" aria-label={`Copiar ${etiqueta}`}>
      {copiado ? 'Copiado' : 'Copiar'}
    </button>
  );
}

// Pago con Yape al número del negocio: el cliente yapea y reporta su número de operación.
// La caja lo verifica en la app de Yape y el pedido se confirma solo en esta página.
export default function PagoYape({ sesion, codigo, rechazo, onReportado }) {
  const [form, setForm] = useState({ operacion: '', pagador: '' });
  const [errores, setErrores] = useState({});
  useEnfocarError(errores);
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const numero = sesion.numero.replace(/(\d{3})(\d{3})(\d{3})/, '$1 $2 $3');

  const poner = (campo, valor) => {
    setForm((f) => ({ ...f, [campo]: valor }));
    setErrores((e) => ({ ...e, [campo]: undefined }));
  };

  async function reportar(e) {
    e.preventDefault();
    setError('');
    setEnviando(true);
    try {
      const { data } = await api.post(`/pedidos/${codigo}/yape`, form);
      onReportado(data);
    } catch (err) {
      setErrores(erroresPorCampo(err));
      setError(mensajeError(err));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="space-y-5">
      {rechazo && (
        <Aviso tipo="error">
          No pudimos confirmar tu pago anterior: {rechazo}. Revisa el número de operación en tu Yape y envíalo de nuevo.
        </Aviso>
      )}

      <section aria-labelledby="yape-paso-1">
        <h2 id="yape-paso-1" className="text-lg">
          1. Yapea {soles(sesion.monto)}
        </h2>
        <div className="mt-3 grid gap-4 sm:grid-cols-[auto_1fr] sm:items-center">
          {sesion.qrUrl ? (
            <div className="mx-auto text-center sm:mx-0">
              <img src={sesion.qrUrl} alt="Código QR de Yape del negocio" className="h-52 w-52 rounded-sm border border-stone-200 bg-white object-contain p-1" />
              <a href={sesion.qrUrl} download="yape-pastel-nora" className="mt-1 inline-block text-xs text-stone-600 underline">
                Guardar QR en el celular
              </a>
            </div>
          ) : null}
          <dl className="space-y-3 text-sm">
            <div>
              <dt className="text-stone-500">Número Yape</dt>
              <dd className="flex items-center gap-2">
                <span className="font-mono text-2xl font-semibold tracking-wide">{numero}</span>
                <Copiar texto={sesion.numero} etiqueta="número Yape" />
              </dd>
            </div>
            {sesion.titular && (
              <div>
                <dt className="text-stone-500">A nombre de</dt>
                <dd className="font-medium">{sesion.titular}</dd>
              </div>
            )}
            <div>
              <dt className="text-stone-500">Monto exacto</dt>
              <dd className="flex items-center gap-2">
                <span className="text-2xl font-semibold">{soles(sesion.monto)}</span>
                <Copiar texto={sesion.monto.toFixed(2)} etiqueta="monto" />
              </dd>
            </div>
          </dl>
        </div>
        <p className="mt-3 text-sm text-stone-600">
          Escanea el QR desde tu app de Yape o yapea al número. En celular puedes guardar el QR y subirlo desde la galería en Yape.
        </p>
      </section>

      <section aria-labelledby="yape-paso-2" className="border-t border-stone-200 pt-5">
        <h2 id="yape-paso-2" className="text-lg">
          2. Avísanos que ya pagaste
        </h2>
        <p className="mt-1 text-sm text-stone-600">Los encuentras en la constancia que muestra Yape al terminar el pago.</p>
        {error && (
          <Aviso tipo="error" className="mt-3">
            {error}
          </Aviso>
        )}
        <form onSubmit={reportar} className="mt-3 grid gap-4 sm:grid-cols-2" noValidate>
          <Campo etiqueta="Número de operación" error={errores.operacion} ayuda="Solo números, p. ej. 12345678">
            <input
              inputMode="numeric"
              autoComplete="off"
              maxLength={20}
              value={form.operacion}
              onChange={(e) => poner('operacion', e.target.value.replace(/\D/g, ''))}
              className={claseInput}
            />
          </Campo>
          <Campo etiqueta="Nombre de tu cuenta Yape" error={errores.pagador} ayuda="Como aparece en Yape, p. ej. Juan Pérez">
            <input autoComplete="name" maxLength={80} value={form.pagador} onChange={(e) => poner('pagador', e.target.value)} className={claseInput} />
          </Campo>
          <div className="sm:col-span-2">
            <Boton variante="primario" disabled={enviando}>
              {enviando ? 'Enviando…' : 'Ya pagué, enviar'}
            </Boton>
          </div>
        </form>
      </section>
    </div>
  );
}
