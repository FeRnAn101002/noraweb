import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { api, mensajeError } from '../lib/api';
import { fechaLarga, hoyLima } from '../lib/fechas';
import { useNegocio } from '../lib/negocio';
import { useAuth } from '../context/AuthContext';
import { Aviso, Boton, Campo, Tarjeta, claseInput, erroresPorCampo, useEnfocarError } from '../components/ui';

const AVISO_INDECOPI =
  'La formulación del reclamo no impide acudir a otras vías de solución de controversias ni es requisito previo para interponer una denuncia ante el INDECOPI.';

function Proveedor({ negocio }) {
  if (!negocio) return null;
  return (
    <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
      <div>
        <dt className="inline text-stone-500">Proveedor: </dt>
        <dd className="inline">{negocio.razonSocial || negocio.nombre}</dd>
      </div>
      {negocio.ruc && (
        <div>
          <dt className="inline text-stone-500">RUC: </dt>
          <dd className="inline">{negocio.ruc}</dd>
        </div>
      )}
      <div className="sm:col-span-2">
        <dt className="inline text-stone-500">Dirección: </dt>
        <dd className="inline">{negocio.direccion}</dd>
      </div>
    </dl>
  );
}

function Constancia({ resultado, datos, negocio }) {
  return (
    <div className="constancia mx-auto max-w-2xl space-y-4">
      <Aviso tipo="exito">
        Registramos tu {datos.tipo === 'RECLAMO' ? 'reclamo' : 'queja'}. Te enviamos una copia a <strong>{resultado.email}</strong>.
      </Aviso>
      <Tarjeta>
        <p className="text-sm text-stone-500">Hoja de Reclamación virtual</p>
        <p className="font-mono text-3xl font-bold">{resultado.codigo}</p>
        <p className="mt-2 text-sm">Fecha: {fechaLarga(hoyLima())}</p>
        <div className="mt-3">
          <Proveedor negocio={negocio} />
        </div>
        <p className="mt-4">
          Te responderemos {datos.respuestaPor === 'CORREO' ? 'por correo' : 'por carta a tu domicilio'} a más tardar el{' '}
          <strong>{fechaLarga(resultado.fechaLimite)}</strong> (15 días hábiles improrrogables).
        </p>
        <p className="mt-3 text-xs text-stone-500">{AVISO_INDECOPI}</p>
      </Tarjeta>
      <Boton onClick={() => window.print()} className="print:hidden">
        Imprimir constancia
      </Boton>
    </div>
  );
}

// Libro de Reclamaciones virtual (Código de Protección y Defensa del Consumidor, D.S. 011-2011-PCM)
export default function LibroReclamaciones() {
  const negocio = useNegocio();
  const { usuario } = useAuth();
  const [params] = useSearchParams();
  const [form, setForm] = useState({
    tipo: 'RECLAMO',
    nombres: usuario?.rol === 'CLIENTE' ? usuario.nombres : '',
    docTipo: 'DNI',
    docNumero: '',
    domicilio: '',
    email: usuario?.rol === 'CLIENTE' ? usuario.email : '',
    telefono: usuario?.rol === 'CLIENTE' ? (usuario.celular ?? '') : '',
    menorEdad: false,
    apoderado: '',
    bienTipo: 'PRODUCTO',
    bienDescripcion: '',
    montoReclamado: '',
    numeroPedido: params.get('pedido') ?? '',
    detalle: '',
    pedidoCliente: '',
    respuestaPor: 'CORREO',
    declaracion: false,
  });
  const [errores, setErrores] = useState({});
  useEnfocarError(errores);
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState(null);

  // La sesión puede terminar de cargar después del primer render: completa solo los campos vacíos
  useEffect(() => {
    if (usuario?.rol !== 'CLIENTE') return;
    setForm((f) => ({
      ...f,
      nombres: f.nombres || usuario.nombres,
      email: f.email || usuario.email,
      telefono: f.telefono || (usuario.celular ?? ''),
    }));
  }, [usuario]);

  const poner = (campo, valor) => {
    setForm((f) => ({ ...f, [campo]: valor }));
    setErrores((e) => ({ ...e, [campo]: undefined }));
    setError('');
  };

  async function enviar(e) {
    e.preventDefault();
    const nuevos = {};
    if (form.nombres.trim().length < 3) nuevos.nombres = 'Ingresa tu nombre completo';
    if (form.docTipo === 'DNI' ? !/^\d{8}$/.test(form.docNumero) : !/^[A-Za-z0-9]{8,15}$/.test(form.docNumero)) {
      nuevos.docNumero = form.docTipo === 'DNI' ? 'El DNI tiene 8 dígitos' : 'Documento no válido';
    }
    if (form.domicilio.trim().length < 5) nuevos.domicilio = 'Ingresa tu domicilio';
    if (!/^\S+@\S+\.\S+$/.test(form.email)) nuevos.email = 'Correo no válido';
    if (form.menorEdad && form.apoderado.trim().length < 3) nuevos.apoderado = 'Indica el nombre de tu padre, madre o apoderado';
    if (form.bienDescripcion.trim().length < 3) nuevos.bienDescripcion = 'Describe el producto o servicio';
    if (form.montoReclamado !== '' && !(Number(form.montoReclamado) >= 0)) nuevos.montoReclamado = 'Monto no válido';
    if (form.detalle.trim().length < 10) nuevos.detalle = 'Cuéntanos qué pasó (mínimo 10 caracteres)';
    if (form.pedidoCliente.trim().length < 5) nuevos.pedidoCliente = 'Indica qué solución esperas';
    if (!form.declaracion) nuevos.declaracion = 'Debes confirmar que la información es verdadera';
    if (Object.keys(nuevos).length) {
      setErrores(nuevos);
      setError('Revisa los campos marcados');
      return;
    }

    setEnviando(true);
    try {
      const { data } = await api.post('/reclamos', {
        ...form,
        montoReclamado: form.montoReclamado === '' ? null : Math.round(Number(form.montoReclamado) * 100) / 100,
        numeroPedido: form.numeroPedido.trim() || null,
        apoderado: form.menorEdad ? form.apoderado : null,
      });
      setResultado(data);
      window.scrollTo({ top: 0 });
    } catch (err) {
      setErrores(erroresPorCampo(err));
      setError(mensajeError(err));
    } finally {
      setEnviando(false);
    }
  }

  if (resultado) return <Constancia resultado={resultado} datos={form} negocio={negocio} />;

  return (
    <form onSubmit={enviar} className="mx-auto max-w-3xl space-y-5" noValidate>
      <div>
        <h1 className="text-4xl">Libro de Reclamaciones</h1>
        <p className="text-stone-600">Hoja de Reclamación virtual · {fechaLarga(hoyLima())}</p>
      </div>
      <Tarjeta>
        <Proveedor negocio={negocio} />
        <p className="mt-3 text-sm text-stone-600">
          Conforme al Código de Protección y Defensa del Consumidor, este establecimiento cuenta con un Libro de Reclamaciones a tu
          disposición. Responderemos en un plazo no mayor a <strong>15 días hábiles</strong> improrrogables.
        </p>
      </Tarjeta>

      <Tarjeta>
        <h2 className="text-lg">1. Identificación del consumidor reclamante</h2>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <Campo etiqueta="Nombres y apellidos" error={errores.nombres} className="sm:col-span-2">
            <input autoComplete="name" value={form.nombres} onChange={(e) => poner('nombres', e.target.value)} className={claseInput} />
          </Campo>
          <Campo etiqueta="Tipo de documento">
            <select value={form.docTipo} onChange={(e) => poner('docTipo', e.target.value)} className={claseInput}>
              <option value="DNI">DNI</option>
              <option value="CE">Carné de extranjería</option>
              <option value="PASAPORTE">Pasaporte</option>
              <option value="RUC">RUC</option>
            </select>
          </Campo>
          <Campo etiqueta="Número de documento" error={errores.docNumero}>
            <input value={form.docNumero} maxLength={15} onChange={(e) => poner('docNumero', e.target.value.trim())} className={claseInput} />
          </Campo>
          <Campo etiqueta="Domicilio" error={errores.domicilio} className="sm:col-span-2">
            <input autoComplete="street-address" value={form.domicilio} onChange={(e) => poner('domicilio', e.target.value)} className={claseInput} />
          </Campo>
          <Campo etiqueta="Correo electrónico" error={errores.email}>
            <input type="email" autoComplete="email" value={form.email} onChange={(e) => poner('email', e.target.value)} className={claseInput} />
          </Campo>
          <Campo etiqueta="Teléfono (opcional)" error={errores.telefono}>
            <input type="tel" autoComplete="tel" value={form.telefono} onChange={(e) => poner('telefono', e.target.value)} className={claseInput} />
          </Campo>
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input type="checkbox" checked={form.menorEdad} onChange={(e) => poner('menorEdad', e.target.checked)} />
            Soy menor de edad
          </label>
          {form.menorEdad && (
            <Campo etiqueta="Nombre del padre, madre o apoderado" error={errores.apoderado} className="sm:col-span-2">
              <input value={form.apoderado} onChange={(e) => poner('apoderado', e.target.value)} className={claseInput} />
            </Campo>
          )}
        </div>
      </Tarjeta>

      <Tarjeta>
        <h2 className="text-lg">2. Identificación del bien contratado</h2>
        <div className="mt-3 flex gap-6 text-sm">
          {[
            ['PRODUCTO', 'Producto'],
            ['SERVICIO', 'Servicio'],
          ].map(([v, t]) => (
            <label key={v} className="flex items-center gap-2">
              <input type="radio" checked={form.bienTipo === v} onChange={() => poner('bienTipo', v)} />
              {t}
            </label>
          ))}
        </div>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <Campo etiqueta="Descripción" error={errores.bienDescripcion} className="sm:col-span-2">
            <input value={form.bienDescripcion} onChange={(e) => poner('bienDescripcion', e.target.value)} className={claseInput} placeholder="Pastel de choclo dulce, 2 porciones" />
          </Campo>
          <Campo etiqueta="Monto reclamado en S/ (opcional)" error={errores.montoReclamado}>
            <input type="number" min="0" step="0.10" value={form.montoReclamado} onChange={(e) => poner('montoReclamado', e.target.value)} className={claseInput} />
          </Campo>
          <Campo etiqueta="N.° de pedido (opcional)" error={errores.numeroPedido}>
            <input value={form.numeroPedido} maxLength={20} onChange={(e) => poner('numeroPedido', e.target.value.toUpperCase())} className={claseInput} placeholder="NW-ABC234" />
          </Campo>
        </div>
      </Tarjeta>

      <Tarjeta>
        <h2 className="text-lg">3. Detalle de la reclamación y pedido del consumidor</h2>
        <fieldset className="mt-3 grid gap-2 sm:grid-cols-2">
          <legend className="sr-only">Tipo</legend>
          {[
            ['RECLAMO', 'Reclamo', 'Disconformidad relacionada con los productos o servicios.'],
            ['QUEJA', 'Queja', 'Disconformidad no relacionada con los productos o servicios, o malestar respecto a la atención al público.'],
          ].map(([v, t, d]) => (
            <label key={v} className={`flex cursor-pointer gap-3 rounded-sm border p-3 ${form.tipo === v ? 'border-ink bg-porcelain' : 'border-stone-300'}`}>
              <input type="radio" className="mt-1" checked={form.tipo === v} onChange={() => poner('tipo', v)} />
              <span>
                <span className="font-medium">{t}</span>
                <span className="block text-sm text-stone-600">{d}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <div className="mt-4 space-y-4">
          <Campo etiqueta="Detalle" error={errores.detalle}>
            <textarea rows={5} maxLength={3000} value={form.detalle} onChange={(e) => poner('detalle', e.target.value)} className={claseInput} />
          </Campo>
          <Campo etiqueta="Pedido (¿qué solución esperas?)" error={errores.pedidoCliente}>
            <textarea rows={3} maxLength={2000} value={form.pedidoCliente} onChange={(e) => poner('pedidoCliente', e.target.value)} className={claseInput} />
          </Campo>
          <fieldset>
            <legend className="text-sm text-stone-700">¿Cómo quieres recibir la respuesta?</legend>
            <div className="mt-1 flex gap-6 text-sm">
              {[
                ['CORREO', 'Por correo electrónico'],
                ['DOMICILIO', 'Por carta a mi domicilio'],
              ].map(([v, t]) => (
                <label key={v} className="flex items-center gap-2">
                  <input type="radio" checked={form.respuestaPor === v} onChange={() => poner('respuestaPor', v)} />
                  {t}
                </label>
              ))}
            </div>
          </fieldset>
        </div>
      </Tarjeta>

      <Tarjeta>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1" checked={form.declaracion} onChange={(e) => poner('declaracion', e.target.checked)} />
          <span>Declaro que la información proporcionada es verdadera. Acepto que mis datos se usen para atender este reclamo, según la política de privacidad.</span>
        </label>
        {errores.declaracion && <p className="mt-1 text-xs text-red-700">{errores.declaracion}</p>}
        <p className="mt-3 text-xs text-stone-500">{AVISO_INDECOPI}</p>
        {error && (
          <Aviso tipo="error" className="mt-3">
            {error}
          </Aviso>
        )}
        <Boton variante="primario" tamano="lg" className="mt-4" disabled={enviando}>
          {enviando ? 'Registrando…' : 'Enviar hoja de reclamación'}
        </Boton>
      </Tarjeta>
    </form>
  );
}
