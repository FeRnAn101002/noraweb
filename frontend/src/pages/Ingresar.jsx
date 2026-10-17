import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { INICIO_POR_ROL, useAuth } from '../context/AuthContext';
import { mensajeError } from '../lib/api';
import { Boton, Campo, claseInput } from '../components/ui';

export default function Ingresar() {
  const { iniciarSesion } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [modo, setModo] = useState('password'); // password | pin
  const [form, setForm] = useState({ email: '', password: '', pin: '' });
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);

  const cambiar = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
    setError('');
  };

  async function enviar(e) {
    e.preventDefault();
    if (!form.email || (modo === 'password' ? !form.password : !form.pin)) {
      setError('Completa tu correo y tu clave');
      return;
    }
    setEnviando(true);
    try {
      const usuario =
        modo === 'password'
          ? await iniciarSesion('/auth/login', { email: form.email, password: form.password })
          : await iniciarSesion('/auth/login-pin', { email: form.email, pin: form.pin });
      if (usuario.debeCambiarClave) navigate('/cambiar-clave', { replace: true });
      else navigate(location.state?.desde ?? INICIO_POR_ROL[usuario.rol], { replace: true });
    } catch (err) {
      setError(mensajeError(err));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="mx-auto grid max-w-4xl border border-stone-200 md:grid-cols-2">
      <div className="sobre-oscuro hidden flex-col justify-between bg-ink p-10 text-white md:flex">
        <p className="etiqueta text-maiz">Tu cuenta</p>
        <div>
          <p className="titular text-6xl">Pide y recoge sin hacer cola</p>
          <p className="mt-4 text-white/75">Con tu cuenta ves el estado de tus pedidos y tu código de recojo. El personal ingresa con su PIN.</p>
        </div>
      </div>
      <div className="bg-white p-8 sm:p-10">
        <h1 className="text-4xl">Ingresar</h1>
        <div className="mt-6 grid grid-cols-2 gap-1 rounded-full bg-mist p-1 text-sm" role="group" aria-label="Forma de ingreso">
          {[
            ['password', 'Con contraseña'],
            ['pin', 'Personal (PIN)'],
          ].map(([valor, texto]) => (
            <button
              key={valor}
              type="button"
              onClick={() => setModo(valor)}
              aria-pressed={modo === valor}
              className={`min-h-11 rounded-full py-2 transition-colors ${modo === valor ? 'bg-ink text-white' : 'text-charcoal hover:text-ink'}`}
            >
              {texto}
            </button>
          ))}
        </div>

        <form onSubmit={enviar} className="mt-6 space-y-4" noValidate>
          <Campo etiqueta="Correo">
            <input name="email" type="email" autoComplete="username" value={form.email} onChange={cambiar} className={claseInput} />
          </Campo>
          {modo === 'password' ? (
            <Campo etiqueta="Contraseña">
              <input name="password" type="password" autoComplete="current-password" value={form.password} onChange={cambiar} className={claseInput} />
            </Campo>
          ) : (
            <Campo etiqueta="PIN">
              <input
                name="pin"
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={form.pin}
                onChange={cambiar}
                className={`${claseInput} text-center text-2xl tracking-[0.5em]`}
              />
            </Campo>
          )}
          {error && <p className="text-sm text-red-700">{error}</p>}
          <Boton variante="primario" tamano="lg" className="w-full" disabled={enviando}>
            {enviando ? 'Ingresando…' : 'Ingresar'}
          </Boton>
        </form>
        <p className="mt-6 text-sm text-charcoal">
          ¿Primera vez?{' '}
          <Link to="/registro" state={location.state} className="font-medium text-ink underline underline-offset-4">
            Crea tu cuenta
          </Link>
        </p>
      </div>
    </div>
  );
}
