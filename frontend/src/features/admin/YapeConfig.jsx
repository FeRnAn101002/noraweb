import { useEffect, useState } from 'react';
import { api, mensajeError } from '../../lib/api';
import { Aviso, Boton, Campo, Tarjeta, claseInput, erroresPorCampo } from '../../components/ui';

// Cuenta Yape del negocio que ven los clientes al pagar un pedido web
export default function YapeConfig() {
  const [form, setForm] = useState(null);
  const [errores, setErrores] = useState({});
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [subiendo, setSubiendo] = useState(false);

  useEffect(() => {
    api
      .get('/admin/yape')
      .then(({ data }) => setForm(data))
      .catch((e) => setError(mensajeError(e)));
  }, []);

  if (!form) return error ? <Aviso tipo="error">{error}</Aviso> : null;

  const poner = (campo, valor) => {
    setForm((f) => ({ ...f, [campo]: valor }));
    setErrores((e) => ({ ...e, [campo]: undefined }));
    setAviso('');
  };

  async function guardar(e) {
    e.preventDefault();
    setError('');
    try {
      const { data } = await api.put('/admin/yape', { numero: form.numero, titular: form.titular });
      setForm(data);
      setAviso('Datos de Yape guardados');
    } catch (err) {
      setErrores(erroresPorCampo(err));
      setError(mensajeError(err));
    }
  }

  async function subirQr(e) {
    const archivo = e.target.files?.[0];
    e.target.value = '';
    if (!archivo) return;
    if (archivo.size > 2 * 1024 * 1024) return setError('La imagen no debe pesar más de 2 MB');
    const datos = new FormData();
    datos.append('imagen', archivo);
    setSubiendo(true);
    setError('');
    try {
      const { data } = await api.post('/admin/yape/qr', datos);
      setForm(data);
      setAviso('QR actualizado');
    } catch (err) {
      setError(mensajeError(err));
    } finally {
      setSubiendo(false);
    }
  }

  return (
    <Tarjeta>
      <h2 className="text-lg">Pago con Yape</h2>
      <p className="text-sm text-stone-600">
        Los clientes yapean a esta cuenta y la caja confirma cada pago en <strong>Pagos Yape</strong>. Descarga el QR desde tu app de Yape (Mi QR →
        Descargar) y súbelo aquí.
      </p>
      {!form.numero && (
        <Aviso tipo="alerta" className="mt-3">
          Mientras no registres el número, los clientes no podrán pagar sus pedidos web.
        </Aviso>
      )}
      {error && (
        <Aviso tipo="error" className="mt-3">
          {error}
        </Aviso>
      )}
      {aviso && (
        <Aviso tipo="exito" className="mt-3">
          {aviso}
        </Aviso>
      )}
      <div className="mt-4 grid gap-5 sm:grid-cols-[auto_1fr]">
        <div className="text-center">
          <div className="flex h-40 w-40 items-center justify-center rounded-sm border border-dashed border-stone-300 bg-white p-1">
            {form.qrUrl ? <img src={form.qrUrl} alt="QR de Yape del negocio" className="h-full w-full object-contain" /> : <span className="text-sm text-stone-500">Sin QR</span>}
          </div>
          <label className="mt-2 inline-block cursor-pointer rounded-sm border border-stone-300 px-3 py-1.5 text-sm hover:bg-mist">
            {subiendo ? 'Subiendo…' : form.qrUrl ? 'Cambiar QR' : 'Subir QR'}
            <input type="file" accept="image/png,image/jpeg,image/webp" onChange={subirQr} disabled={subiendo} className="sr-only" />
          </label>
        </div>
        <form onSubmit={guardar} className="grid content-start gap-4" noValidate>
          <Campo etiqueta="Celular de Yape" error={errores.numero} ayuda="9 dígitos, el número con el que recibes los Yape">
            <input inputMode="numeric" maxLength={9} value={form.numero} onChange={(e) => poner('numero', e.target.value.replace(/\D/g, ''))} className={claseInput} />
          </Campo>
          <Campo etiqueta="Nombre del titular" error={errores.titular} ayuda="Como lo ve el cliente al yapear, para que confirme que paga al lugar correcto">
            <input maxLength={80} value={form.titular} onChange={(e) => poner('titular', e.target.value)} className={claseInput} />
          </Campo>
          <div>
            <Boton variante="primario">Guardar Yape</Boton>
          </div>
        </form>
      </div>
    </Tarjeta>
  );
}
