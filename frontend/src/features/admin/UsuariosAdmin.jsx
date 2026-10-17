import { useCallback, useEffect, useState } from 'react';
import { api, mensajeError } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { Aviso, Boton, Campo, Insignia, Tarjeta, claseInput, erroresPorCampo, useEnfocarError } from '../../components/ui';

const ROLES = [
  { valor: 'MOZO', texto: 'Mozo' },
  { valor: 'CAJERO', texto: 'Caja' },
  { valor: 'COCINA', texto: 'Cocina' },
  { valor: 'ADMIN', texto: 'Administrador' },
];
const textoRol = (rol) => ROLES.find((r) => r.valor === rol)?.texto ?? rol;
const VACIO = { nombres: '', email: '', celular: '', rol: 'MOZO', pin: '' };

// Muestra la clave temporal una sola vez, para que el administrador la entregue en persona
function ClaveTemporal({ datos, onCerrar }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <Aviso tipo="exito">
      <p>
        Clave temporal de <strong>{datos.usuario.nombres}</strong> ({datos.usuario.email}):
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <code className="rounded-sm bg-white px-3 py-1.5 font-mono text-lg tracking-wider">{datos.claveTemporal}</code>
        <Boton
          tamano="sm"
          onClick={() => {
            navigator.clipboard?.writeText(datos.claveTemporal).then(() => setCopiado(true), () => {});
          }}
        >
          {copiado ? 'Copiada' : 'Copiar'}
        </Boton>
        <Boton tamano="sm" variante="fantasma" onClick={onCerrar}>
          Ya la entregué
        </Boton>
      </div>
      <p className="mt-2 text-xs">No se volverá a mostrar. Al ingresar por primera vez, el sistema le pedirá crear su propia clave.</p>
    </Aviso>
  );
}

function FormularioAlta({ onCreado, onCancelar }) {
  const [form, setForm] = useState(VACIO);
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
    if (form.nombres.trim().length < 2) nuevos.nombres = 'Ingresa el nombre';
    if (!/^\S+@\S+\.\S+$/.test(form.email)) nuevos.email = 'Correo no válido';
    if (form.celular && !/^9\d{8}$/.test(form.celular)) nuevos.celular = 'Celular de 9 dígitos que empiece con 9';
    if (form.pin && !/^\d{4,6}$/.test(form.pin)) nuevos.pin = 'PIN de 4 a 6 dígitos';
    if (Object.keys(nuevos).length) return setErrores(nuevos);

    setEnviando(true);
    try {
      const { data } = await api.post('/admin/usuarios', { ...form, nombres: form.nombres.trim(), email: form.email.trim() });
      onCreado(data);
    } catch (err) {
      setErrores(erroresPorCampo(err));
      setError(mensajeError(err));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Tarjeta className="border-ink">
      <h2 className="text-xl">Nuevo usuario del personal</h2>
      <form onSubmit={enviar} className="mt-4 grid gap-4 sm:grid-cols-2" noValidate>
        <Campo etiqueta="Nombres" error={errores.nombres}>
          <input value={form.nombres} onChange={(e) => poner('nombres', e.target.value)} className={claseInput} placeholder="Rosa Mamani" />
        </Campo>
        <Campo etiqueta="Correo" error={errores.email}>
          <input type="email" value={form.email} onChange={(e) => poner('email', e.target.value)} className={claseInput} placeholder="rosa@pasteldechoclonora.pe" />
        </Campo>
        <Campo etiqueta="Celular (opcional)" error={errores.celular}>
          <input inputMode="numeric" maxLength={9} value={form.celular} onChange={(e) => poner('celular', e.target.value)} className={claseInput} placeholder="987654321" />
        </Campo>
        <Campo etiqueta="Rol" error={errores.rol}>
          <select value={form.rol} onChange={(e) => poner('rol', e.target.value)} className={claseInput}>
            {ROLES.map((r) => (
              <option key={r.valor} value={r.valor}>
                {r.texto}
              </option>
            ))}
          </select>
        </Campo>
        <Campo etiqueta="PIN para ingreso rápido (opcional)" ayuda="4 a 6 dígitos, para los equipos del local" error={errores.pin}>
          <input inputMode="numeric" maxLength={6} value={form.pin} onChange={(e) => poner('pin', e.target.value)} className={claseInput} />
        </Campo>
        {error && (
          <Aviso tipo="error" className="sm:col-span-2">
            {error}
          </Aviso>
        )}
        <div className="flex gap-2 sm:col-span-2">
          <Boton variante="primario" disabled={enviando}>
            {enviando ? 'Creando…' : 'Crear usuario'}
          </Boton>
          <Boton type="button" variante="fantasma" onClick={onCancelar}>
            Cancelar
          </Boton>
        </div>
      </form>
    </Tarjeta>
  );
}

function FilaUsuario({ u, esYo, onActualizado, onClave, onError }) {
  const [pin, setPin] = useState('');
  const [editandoPin, setEditandoPin] = useState(false);

  async function ejecutar(peticion) {
    try {
      const { data } = await peticion();
      onActualizado(data);
      return true;
    } catch (err) {
      onError(mensajeError(err));
      return false;
    }
  }

  return (
    <li className={`flex flex-wrap items-center gap-3 px-4 py-3 ${u.activo ? '' : 'bg-mist text-stone-500'}`}>
      <div className="min-w-56 flex-1">
        <p className="font-medium">
          {u.nombres} {esYo && <span className="text-xs text-stone-500">(tú)</span>}
        </p>
        <p className="text-sm text-stone-500">{u.email}</p>
        <div className="mt-1 flex flex-wrap gap-1.5">
          {!u.activo && <Insignia color="rojo">Desactivado</Insignia>}
          {u.debeCambiarClave && <Insignia color="ambar">Clave temporal</Insignia>}
          {u.bloqueado && <Insignia color="rojo">Bloqueado 15 min</Insignia>}
          <Insignia color={u.tienePin ? 'verde' : 'stone'}>{u.tienePin ? 'Con PIN' : 'Sin PIN'}</Insignia>
        </div>
      </div>
      <select
        value={u.rol}
        disabled={esYo}
        onChange={(e) => ejecutar(() => api.patch(`/admin/usuarios/${u.id}`, { rol: e.target.value }))}
        className={`${claseInput} w-40!`}
        aria-label={`Rol de ${u.nombres}`}
      >
        {ROLES.map((r) => (
          <option key={r.valor} value={r.valor}>
            {r.texto}
          </option>
        ))}
      </select>
      <div className="flex flex-wrap gap-2">
        {editandoPin ? (
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (!/^\d{4,6}$/.test(pin)) return onError('El PIN debe tener de 4 a 6 dígitos');
              ejecutar(() => api.put(`/admin/usuarios/${u.id}/pin`, { pin })).then((ok) => {
                if (!ok) return;
                setEditandoPin(false);
                setPin('');
              });
            }}
          >
            <input inputMode="numeric" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value)} className={`${claseInput} w-24!`} placeholder="PIN" aria-label="Nuevo PIN" />
            <Boton tamano="sm" variante="primario">
              Guardar
            </Boton>
            <Boton type="button" tamano="sm" variante="fantasma" onClick={() => setEditandoPin(false)}>
              Cancelar
            </Boton>
          </form>
        ) : (
          <Boton tamano="sm" onClick={() => setEditandoPin(true)}>
            {u.tienePin ? 'Cambiar PIN' : 'Definir PIN'}
          </Boton>
        )}
        <Boton tamano="sm" onClick={() => api.post(`/admin/usuarios/${u.id}/restablecer-clave`).then(({ data }) => onClave(data), (err) => onError(mensajeError(err)))}>
          Restablecer clave
        </Boton>
        {!esYo && (
          <Boton
            tamano="sm"
            variante={u.activo ? 'peligro' : 'primario'}
            onClick={() => ejecutar(() => api.patch(`/admin/usuarios/${u.id}`, { activo: !u.activo }))}
          >
            {u.activo ? 'Desactivar' : 'Activar'}
          </Boton>
        )}
      </div>
    </li>
  );
}

export default function UsuariosAdmin() {
  const { usuario: yo } = useAuth();
  const [datos, setDatos] = useState(null);
  const [creando, setCreando] = useState(false);
  const [clave, setClave] = useState(null);
  const [error, setError] = useState('');

  const cargar = useCallback(() => {
    api
      .get('/admin/usuarios')
      .then(({ data }) => setDatos(data))
      .catch((e) => setError(mensajeError(e)));
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-4xl">Usuarios del personal</h1>
          {datos && <p className="text-sm text-stone-600">{datos.totalClientes} cliente(s) registrados en la web</p>}
        </div>
        {!creando && (
          <Boton variante="primario" onClick={() => { setCreando(true); setClave(null); }}>
            Nuevo usuario
          </Boton>
        )}
      </div>

      {error && <Aviso tipo="error">{error}</Aviso>}
      {clave && <ClaveTemporal datos={clave} onCerrar={() => setClave(null)} />}
      {creando && (
        <FormularioAlta
          onCreado={(data) => {
            setClave(data);
            setCreando(false);
            cargar();
          }}
          onCancelar={() => setCreando(false)}
        />
      )}

      <Tarjeta className="p-0 sm:p-0">
        <ul className="divide-y divide-stone-100">
          {datos?.personal.map((u) => (
            <FilaUsuario
              key={u.id}
              u={u}
              esYo={u.id === yo?.id}
              onActualizado={() => {
                setError('');
                cargar();
              }}
              onClave={(data) => {
                setClave(data);
                cargar();
              }}
              onError={setError}
            />
          ))}
        </ul>
      </Tarjeta>
    </div>
  );
}
