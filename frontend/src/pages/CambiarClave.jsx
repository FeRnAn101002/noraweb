import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router';
import { INICIO_POR_ROL, useAuth } from '../context/AuthContext';
import { mensajeError } from '../lib/api';
import { Aviso, Boton, Campo, claseInput, erroresPorCampo, useEnfocarError } from '../components/ui';

export default function CambiarClave() {
  const { usuario, iniciarSesion } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ actual: '', nueva: '', repetir: '' });
  const [errores, setErrores] = useState({});
  useEnfocarError(errores);
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);

  if (!usuario) return <Navigate to="/ingresar" replace />;

  const cambiar = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
    setErrores({ ...errores, [e.target.name]: undefined });
    setError('');
  };

  async function enviar(e) {
    e.preventDefault();
    const nuevos = {};
    if (!form.actual) nuevos.actual = 'Ingresa tu clave actual';
    if (form.nueva.length < 8) nuevos.nueva = 'Mínimo 8 caracteres, con letras y números';
    if (form.nueva !== form.repetir) nuevos.repetir = 'Las claves no coinciden';
    if (Object.keys(nuevos).length) return setErrores(nuevos);

    setEnviando(true);
    try {
      const u = await iniciarSesion('/auth/cambiar-clave', { actual: form.actual, nueva: form.nueva });
      navigate(INICIO_POR_ROL[u.rol], { replace: true });
    } catch (err) {
      setErrores(erroresPorCampo(err));
      setError(mensajeError(err));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="mx-auto max-w-sm rounded-none border border-stone-200 bg-white p-6">
      <h1 className="text-3xl">Cambia tu clave</h1>
      {usuario.debeCambiarClave && (
        <Aviso tipo="alerta" className="mt-3">
          Estás usando una clave temporal. Crea una propia para continuar.
        </Aviso>
      )}
      <form onSubmit={enviar} className="mt-4 space-y-3" noValidate>
        <Campo etiqueta="Clave actual (o temporal)" error={errores.actual}>
          <input name="actual" type="password" autoComplete="current-password" value={form.actual} onChange={cambiar} className={claseInput} />
        </Campo>
        <Campo etiqueta="Nueva clave" error={errores.nueva} ayuda="Mínimo 8 caracteres, con letras y números">
          <input name="nueva" type="password" autoComplete="new-password" value={form.nueva} onChange={cambiar} className={claseInput} />
        </Campo>
        <Campo etiqueta="Repite la nueva clave" error={errores.repetir}>
          <input name="repetir" type="password" autoComplete="new-password" value={form.repetir} onChange={cambiar} className={claseInput} />
        </Campo>
        {error && !Object.keys(errores).length && <p className="text-sm text-red-700">{error}</p>}
        <Boton variante="primario" tamano="lg" className="w-full" disabled={enviando}>
          {enviando ? 'Guardando…' : 'Guardar clave'}
        </Boton>
      </form>
    </div>
  );
}
