import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { useAuth } from '../context/AuthContext';
import { mensajeError } from '../lib/api';
import { Aviso, Boton, Campo, claseInput, erroresPorCampo, useEnfocarError } from '../components/ui';

// CU01: registro de cliente con consentimiento de tratamiento de datos (Ley 29733)
export default function Registro() {
  const { iniciarSesion } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ nombres: '', email: '', celular: '', password: '', aceptaPrivacidad: false });
  const [errores, setErrores] = useState({});
  useEnfocarError(errores);
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);

  const poner = (campo, valor) => {
    setForm((f) => ({ ...f, [campo]: valor }));
    setErrores((e) => ({ ...e, [campo]: undefined }));
    setError('');
  };

  async function enviar(e) {
    e.preventDefault();
    const nuevos = {};
    if (form.nombres.trim().length < 2) nuevos.nombres = 'Ingresa tu nombre';
    if (!/^\S+@\S+\.\S+$/.test(form.email)) nuevos.email = 'Correo no válido';
    if (!/^9\d{8}$/.test(form.celular)) nuevos.celular = 'Celular de 9 dígitos que empiece con 9';
    if (form.password.length < 8) nuevos.password = 'Mínimo 8 caracteres';
    if (!form.aceptaPrivacidad) nuevos.aceptaPrivacidad = 'Debes aceptar la política de privacidad';
    if (Object.keys(nuevos).length) return setErrores(nuevos);

    setEnviando(true);
    try {
      await iniciarSesion('/auth/registro', { ...form, nombres: form.nombres.trim(), email: form.email.trim() });
      navigate(location.state?.desde ?? '/', { replace: true });
    } catch (err) {
      setErrores(erroresPorCampo(err));
      setError(mensajeError(err));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="mx-auto max-w-sm rounded-none border border-stone-200 bg-white p-6">
      <h1 className="text-3xl">Crea tu cuenta</h1>
      <p className="mt-1 text-sm text-stone-600">Para pedir por adelantado y ver el estado de tus pedidos.</p>
      <form onSubmit={enviar} className="mt-4 space-y-3" noValidate>
        <Campo etiqueta="Nombre y apellido" error={errores.nombres}>
          <input autoComplete="name" value={form.nombres} onChange={(e) => poner('nombres', e.target.value)} className={claseInput} />
        </Campo>
        <Campo etiqueta="Correo" error={errores.email}>
          <input type="email" autoComplete="email" value={form.email} onChange={(e) => poner('email', e.target.value)} className={claseInput} />
        </Campo>
        <Campo etiqueta="Celular" error={errores.celular}>
          <input type="tel" inputMode="numeric" maxLength={9} autoComplete="tel-national" value={form.celular} onChange={(e) => poner('celular', e.target.value)} className={claseInput} placeholder="987654321" />
        </Campo>
        <Campo etiqueta="Contraseña" error={errores.password} ayuda="Mínimo 8 caracteres">
          <input type="password" autoComplete="new-password" value={form.password} onChange={(e) => poner('password', e.target.value)} className={claseInput} />
        </Campo>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1" checked={form.aceptaPrivacidad} onChange={(e) => poner('aceptaPrivacidad', e.target.checked)} />
          <span>
            Acepto la{' '}
            <Link to="/privacidad" className="text-ink underline" target="_blank">
              política de privacidad
            </Link>{' '}
            y el tratamiento de mis datos para gestionar mis pedidos.
          </span>
        </label>
        {errores.aceptaPrivacidad && <p className="text-xs text-red-700">{errores.aceptaPrivacidad}</p>}
        {error && !Object.values(errores).some(Boolean) && <Aviso tipo="error">{error}</Aviso>}
        <Boton variante="primario" tamano="lg" className="w-full" disabled={enviando}>
          {enviando ? 'Creando cuenta…' : 'Crear cuenta'}
        </Boton>
      </form>
      <p className="mt-4 text-center text-sm text-stone-600">
        ¿Ya tienes cuenta?{' '}
        <Link to="/ingresar" state={location.state} className="font-medium text-ink">
          Ingresa
        </Link>
      </p>
    </div>
  );
}
