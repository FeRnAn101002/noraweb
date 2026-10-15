import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { obtenerSocket } from '../../lib/socket';
import { activarSonido, sonar, sonidoActivo, vibrar } from '../../lib/avisos';
import { useAuth } from '../../context/AuthContext';
import { Boton } from '../../components/ui';

// Aviso cuando cocina marca una comanda como lista (CU11 paso 4): sonido, vibración y banner con la mesa
export default function AvisosSalon() {
  const { usuario } = useAuth();
  const [avisos, setAvisos] = useState([]);
  const [sonido, setSonido] = useState(sonidoActivo());

  useEffect(() => {
    const socket = obtenerSocket();
    const alListo = (datos) => {
      const mio = !datos.mozoId || datos.mozoId === usuario?.id;
      if (!mio) return;
      sonar();
      vibrar();
      setAvisos((a) => [{ ...datos, clave: `${datos.pedido}-${datos.numero}-${Date.now()}` }, ...a].slice(0, 4));
    };
    socket.on('comanda:lista', alListo);
    return () => socket.off('comanda:lista', alListo);
  }, [usuario]);

  return (
    <div className="space-y-2">
      {!sonido && (
        <Boton tamano="sm" variante="fantasma" onClick={() => setSonido(activarSonido())}>
          Activar sonido de avisos
        </Boton>
      )}
      {avisos.map((a) => (
        <div key={a.clave} role="alert" className="flex items-center justify-between gap-3 rounded-none border-2 border-emerald-500 bg-emerald-50 p-3">
          <Link to={`/mozo/pedido/${a.pedido}`} className="font-semibold text-emerald-900">
            Mesa {a.mesas?.join('+')}: comanda #{a.numero} lista para servir
          </Link>
          <Boton tamano="sm" variante="fantasma" onClick={() => setAvisos((lista) => lista.filter((x) => x.clave !== a.clave))} aria-label="Cerrar aviso">
            ✕
          </Boton>
        </div>
      ))}
    </div>
  );
}
