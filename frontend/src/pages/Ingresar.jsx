import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { INICIO_POR_ROL, useAuth } from '../context/AuthContext';
import { mensajeError } from '../lib/api';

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
    <div className="mx-auto max-w-sm rounded-2xl border border-stone-200 bg-white p-6">
      <h1 className="text-xl font-semibold">Ingresar</h1>
      <div className="mt-4 grid grid-cols-2 rounded-lg bg-stone-100 p-1 text-sm">
        {[
          ['password', 'Con contraseña'],
          ['pin', 'Personal (PIN)'],
        ].map(([valor, texto]) => (
          <button
            key={valor}
            type="button"
            onClick={() => setModo(valor)}
            className={`rounded-md py-1.5 ${modo === valor ? 'bg-white font-medium shadow-sm' : 'text-stone-600'}`}
          >
            {texto}
          </button>
        ))}
      </div>

      <form onSubmit={enviar} className="mt-4 space-y-3" noValidate>
        <label className="block text-sm">
          Correo
          <input
            name="email"
            type="email"
            autoComplete="username"
            value={form.email}
            onChange={cambiar}
            className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2"
          />
        </label>
        {modo === 'password' ? (
          <label className="block text-sm">
            Contraseña
            <input
              name="password"
              type="password"
              autoComplete="current-password"
              value={form.password}
              onChange={cambiar}
              className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2"
            />
          </label>
        ) : (
          <label className="block text-sm">
            PIN
            <input
              name="pin"
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={form.pin}
              onChange={cambiar}
              className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-center text-2xl tracking-[0.5em]"
            />
          </label>
        )}
        {error && <p className="text-sm text-red-700">{error}</p>}
        <button
          disabled={enviando}
          className="w-full rounded-lg bg-choclo-600 py-2.5 font-medium text-white hover:bg-choclo-700 disabled:opacity-60"
        >
          {enviando ? 'Ingresando…' : 'Ingresar'}
        </button>
      </form>
      <p className="mt-4 text-center text-sm text-stone-600">
        ¿Primera vez?{' '}
        <Link to="/registro" state={location.state} className="font-medium text-choclo-700">
          Crea tu cuenta
        </Link>
      </p>
    </div>
  );
}
