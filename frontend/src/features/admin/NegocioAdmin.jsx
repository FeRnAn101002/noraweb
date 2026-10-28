import { useEffect, useState } from 'react';
import { api, mensajeError } from '../../lib/api';
import { limpiarCacheNegocio } from '../../lib/negocio';
import { Aviso, Boton, Campo, Tarjeta, claseInput, erroresPorCampo, useEnfocarError } from '../../components/ui';
import YapeConfig from './YapeConfig';

// Datos del proveedor que se muestran en la Hoja de Reclamación, términos y privacidad
export default function NegocioAdmin() {
  const [form, setForm] = useState(null);
  const [feriados, setFeriados] = useState('');
  const [errores, setErrores] = useState({});
  useEnfocarError(errores);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');

  useEffect(() => {
    api
      .get('/admin/negocio')
      .then(({ data }) => {
        setForm(data.negocio);
        setFeriados(data.feriados.join('\n'));
      })
      .catch((e) => setError(mensajeError(e)));
  }, []);

  if (!form) return error ? <Aviso tipo="error">{error}</Aviso> : <p className="text-stone-500">Cargando…</p>;

  const poner = (campo, valor) => {
    setForm((f) => ({ ...f, [campo]: valor }));
    setErrores((e) => ({ ...e, [campo]: undefined }));
    setAviso('');
  };
  const faltan = !form.razonSocial || !form.ruc;

  async function guardar(e) {
    e.preventDefault();
    setError('');
    try {
      const { data } = await api.put('/admin/negocio', form);
      setForm(data.negocio);
      limpiarCacheNegocio();
      setAviso('Datos del negocio guardados');
    } catch (err) {
      setErrores(erroresPorCampo(err));
      setError(mensajeError(err));
    }
  }

  async function guardarFeriados(e) {
    e.preventDefault();
    const fechas = feriados
      .split(/\s+/)
      .map((f) => f.trim())
      .filter(Boolean);
    const malas = fechas.filter((f) => !/^\d{4}-\d{2}-\d{2}$/.test(f));
    if (malas.length) return setError(`Fechas con formato incorrecto (usa AAAA-MM-DD): ${malas.join(', ')}`);
    try {
      const { data } = await api.put('/admin/feriados', { fechas });
      setFeriados(data.feriados.join('\n'));
      setError('');
      setAviso('Feriados guardados');
    } catch (err) {
      setError(mensajeError(err));
    }
  }

  return (
    <div className="space-y-5">
      <h1 className="text-4xl">Datos del negocio</h1>
      {faltan && (
        <Aviso tipo="alerta">
          Completa la razón social y el RUC: son obligatorios en la Hoja de Reclamación virtual y en la política de privacidad.
        </Aviso>
      )}
      {error && <Aviso tipo="error">{error}</Aviso>}
      {aviso && <Aviso tipo="exito">{aviso}</Aviso>}

      <Tarjeta>
        <form onSubmit={guardar} className="grid gap-4 sm:grid-cols-2" noValidate>
          <Campo etiqueta="Nombre comercial" error={errores.nombre}>
            <input value={form.nombre} onChange={(e) => poner('nombre', e.target.value)} className={claseInput} />
          </Campo>
          <Campo etiqueta="Razón social (como figura en SUNAT)" error={errores.razonSocial}>
            <input value={form.razonSocial} onChange={(e) => poner('razonSocial', e.target.value)} className={claseInput} />
          </Campo>
          <Campo etiqueta="RUC" error={errores.ruc}>
            <input inputMode="numeric" maxLength={11} value={form.ruc} onChange={(e) => poner('ruc', e.target.value)} className={claseInput} />
          </Campo>
          <Campo etiqueta="Teléfono" error={errores.telefono}>
            <input value={form.telefono} onChange={(e) => poner('telefono', e.target.value)} className={claseInput} />
          </Campo>
          <Campo etiqueta="Dirección del local" error={errores.direccion} className="sm:col-span-2">
            <input value={form.direccion} onChange={(e) => poner('direccion', e.target.value)} className={claseInput} />
          </Campo>
          <Campo etiqueta="Correo de contacto (público)" ayuda="Para consultas y derechos sobre datos personales" error={errores.email}>
            <input type="email" value={form.email} onChange={(e) => poner('email', e.target.value)} className={claseInput} />
          </Campo>
          <Campo etiqueta="Correo para avisos de reclamos (interno)" ayuda="Recibe un aviso por cada reclamo nuevo" error={errores.emailReclamos}>
            <input type="email" value={form.emailReclamos} onChange={(e) => poner('emailReclamos', e.target.value)} className={claseInput} />
          </Campo>
          <Campo etiqueta="Hora de apertura" error={errores['horario.apertura']}>
            <input type="time" value={form.horario.apertura} onChange={(e) => poner('horario', { ...form.horario, apertura: e.target.value })} className={claseInput} />
          </Campo>
          <Campo etiqueta="Hora de cierre" error={errores['horario.cierre']}>
            <input type="time" value={form.horario.cierre} onChange={(e) => poner('horario', { ...form.horario, cierre: e.target.value })} className={claseInput} />
          </Campo>
          <div className="sm:col-span-2">
            <Boton variante="primario">Guardar datos</Boton>
          </div>
        </form>
      </Tarjeta>

      <YapeConfig />

      <Tarjeta>
        <h2 className="text-lg">Feriados nacionales</h2>
        <p className="text-sm text-stone-600">
          No se cuentan en el plazo de 15 días hábiles del Libro de Reclamaciones. Una fecha por línea (AAAA-MM-DD). Verifícalos cada año en
          El Peruano.
        </p>
        <form onSubmit={guardarFeriados} className="mt-3 space-y-3">
          <textarea rows={8} value={feriados} onChange={(e) => setFeriados(e.target.value)} className={`${claseInput} font-mono text-sm`} aria-label="Feriados" />
          <Boton>Guardar feriados</Boton>
        </form>
      </Tarjeta>
    </div>
  );
}
