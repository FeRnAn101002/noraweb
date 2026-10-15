import { useEffect, useRef, useState } from 'react';
import KRGlue from '@lyracom/embedded-form-glue';
import { api, mensajeError } from '../../lib/api';
import { Aviso } from '../../components/ui';

// Tema "classic" del formulario incrustado (igual que el ejemplo oficial de Izipay)
function cargarTema(staticUrl) {
  const base = `${staticUrl}/static/js/krypton-client/V4.0/ext`;
  if (!document.querySelector(`link[href="${base}/classic-reset.css"]`)) {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = `${base}/classic-reset.css`;
    document.head.appendChild(link);
  }
  if (!document.querySelector(`script[src="${base}/classic.js"]`)) {
    const script = document.createElement('script');
    script.src = `${base}/classic.js`;
    document.head.appendChild(script);
  }
}

/**
 * Formulario incrustado de Izipay (tarjeta y Yape). El resultado firmado (kr-answer + kr-hash)
 * se envía al backend, que lo valida con la clave HMAC antes de confirmar el pedido.
 */
export default function FormularioIzipay({ sesion, onPagado }) {
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(true);
  const krRef = useRef(null);

  useEffect(() => {
    let activo = true;
    cargarTema(sesion.staticUrl);

    KRGlue.loadLibrary(sesion.staticUrl, sesion.publicKey)
      .then(({ KR }) => {
        krRef.current = KR;
        return KR.setFormConfig({ formToken: sesion.formToken, 'kr-language': 'es-ES' });
      })
      .then(({ KR }) => KR.attachForm('#formulario-izipay'))
      .then(({ KR, result }) => {
        if (!activo) return;
        setCargando(false);
        KR.onError((e) => setError(e.errorMessage || 'El pago no se pudo procesar'));
        KR.onSubmit(async (pago) => {
          try {
            const { data } = await api.post('/pagos/izipay/retorno', { krAnswer: pago.rawClientAnswer, krHash: pago.hash });
            onPagado(data);
          } catch (err) {
            setError(mensajeError(err));
          }
          return false; // la navegación la maneja la app
        });
        return KR.showForm(result.formId);
      })
      .catch((e) => activo && setError(e?.message || 'No se pudo cargar el formulario de pago'));

    return () => {
      activo = false;
      krRef.current?.removeForms?.();
    };
  }, [sesion, onPagado]);

  return (
    <div>
      {cargando && <p className="text-stone-500">Cargando formulario seguro de Izipay…</p>}
      <div id="formulario-izipay">
        <div className="kr-embedded" />
      </div>
      {error && (
        <Aviso tipo="error" className="mt-3">
          {error}
        </Aviso>
      )}
    </div>
  );
}
