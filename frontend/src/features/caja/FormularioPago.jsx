import { soles } from '../../lib/api';
import { Campo, claseInput } from '../../components/ui';

export const METODOS = [
  { valor: 'EFECTIVO', texto: 'Efectivo' },
  { valor: 'YAPE', texto: 'Yape' },
  { valor: 'TARJETA', texto: 'Tarjeta' },
];
const COMPROBANTES = [
  { valor: 'NOTA_VENTA', texto: 'Nota de venta' },
  { valor: 'BOLETA', texto: 'Boleta' },
  { valor: 'FACTURA', texto: 'Factura' },
];

export const parteNueva = (monto = 0, etiqueta = null) => ({
  monto,
  etiqueta,
  metodo: 'EFECTIVO',
  recibido: '',
  referencia: '',
  comprobante: { tipo: 'NOTA_VENTA', docNumero: '', razonSocial: '' },
});

const c = (n) => Math.round(Number(n || 0) * 100);

// Errores de una parte antes de enviar (el backend vuelve a validar)
export function erroresParte(p) {
  if (!(c(p.monto) > 0)) return 'El monto debe ser mayor a 0';
  if (p.metodo === 'EFECTIVO' && p.recibido !== '' && c(p.recibido) < c(p.monto)) return 'El efectivo recibido no alcanza';
  if (p.comprobante.tipo === 'FACTURA' && (!/^(10|20)\d{9}$/.test(p.comprobante.docNumero) || p.comprobante.razonSocial.trim().length < 3)) {
    return 'Para factura indica RUC y razón social';
  }
  if (p.comprobante.tipo === 'BOLETA' && c(p.monto) >= 70000 && !/^\d{8}$/.test(p.comprobante.docNumero)) return 'Boleta desde S/ 700: indica el DNI';
  return null;
}

// Convierte una parte del formulario al formato de la API
export function aPagoApi(p, items) {
  const comp = p.comprobante;
  return {
    metodo: p.metodo,
    monto: c(p.monto) / 100,
    recibido: p.metodo === 'EFECTIVO' && p.recibido !== '' ? c(p.recibido) / 100 : null,
    referencia: p.metodo !== 'EFECTIVO' ? p.referencia.trim() || null : null,
    etiqueta: p.etiqueta,
    ...(items?.length ? { items } : {}),
    comprobante:
      comp.tipo === 'FACTURA'
        ? { tipo: 'FACTURA', docTipo: 'RUC', docNumero: comp.docNumero, razonSocial: comp.razonSocial.trim() }
        : comp.tipo === 'BOLETA' && comp.docNumero
          ? { tipo: 'BOLETA', docTipo: 'DNI', docNumero: comp.docNumero }
          : { tipo: comp.tipo },
  };
}

function Chips({ opciones, valor, onChange }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {opciones.map((o) => (
        <button
          key={o.valor}
          type="button"
          onClick={() => onChange(o.valor)}
          aria-pressed={valor === o.valor}
          className={`rounded-sm border px-3 py-1.5 text-sm ${valor === o.valor ? 'border-stone-900 bg-stone-900 text-white' : 'border-stone-300 bg-white hover:bg-mist'}`}
        >
          {o.texto}
        </button>
      ))}
    </div>
  );
}

/** Método, efectivo con vuelto, referencia y comprobante de una parte del pago */
export default function FormularioPago({ parte, onChange, montoEditable = false }) {
  const poner = (cambios) => onChange({ ...parte, ...cambios });
  const vuelto = parte.metodo === 'EFECTIVO' && parte.recibido !== '' ? (c(parte.recibido) - c(parte.monto)) / 100 : null;
  const exacto = Number(parte.monto) || 0;
  const sugeridos = [10, 20, 50, 100, 200].filter((v) => v > exacto).slice(0, 4);
  const error = erroresParte(parte);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-medium">{parte.etiqueta ?? 'Pago'}</span>
        {montoEditable ? (
          <label className="flex items-center gap-2 text-sm">
            S/
            <input
              type="number"
              min="0"
              step="0.10"
              value={parte.monto}
              onChange={(e) => poner({ monto: e.target.value })}
              className={`${claseInput} w-28! text-right font-semibold`}
              aria-label={`Monto de ${parte.etiqueta ?? 'pago'}`}
            />
          </label>
        ) : (
          <span className="text-lg font-semibold">{soles(Number(parte.monto) || 0)}</span>
        )}
      </div>

      <Chips opciones={METODOS} valor={parte.metodo} onChange={(metodo) => poner({ metodo })} />

      {parte.metodo === 'EFECTIVO' ? (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-1.5">
            <button type="button" onClick={() => poner({ recibido: String(exacto) })} className="rounded-sm bg-mist px-2.5 py-1 text-sm hover:bg-stone-200">
              Exacto
            </button>
            {sugeridos.map((v) => (
              <button key={v} type="button" onClick={() => poner({ recibido: String(v) })} className="rounded-sm bg-mist px-2.5 py-1 text-sm hover:bg-stone-200">
                S/ {v}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <Campo etiqueta="Recibe">
              <input type="number" min="0" step="0.10" value={parte.recibido} onChange={(e) => poner({ recibido: e.target.value })} className={`${claseInput} w-28!`} />
            </Campo>
            {vuelto != null && (
              <p className={`pb-2 text-lg font-semibold ${vuelto < 0 ? 'text-red-700' : 'text-emerald-700'}`}>
                {vuelto < 0 ? `Faltan ${soles(-vuelto)}` : `Vuelto ${soles(vuelto)}`}
              </p>
            )}
          </div>
        </div>
      ) : (
        <Campo etiqueta={parte.metodo === 'YAPE' ? 'N.° de operación Yape (opcional)' : 'N.° de operación del POS (opcional)'}>
          <input value={parte.referencia} onChange={(e) => poner({ referencia: e.target.value })} maxLength={80} className={claseInput} />
        </Campo>
      )}

      <div className="space-y-2">
        <Chips opciones={COMPROBANTES} valor={parte.comprobante.tipo} onChange={(tipo) => poner({ comprobante: { ...parte.comprobante, tipo } })} />
        {parte.comprobante.tipo === 'BOLETA' && (
          <Campo etiqueta="DNI (obligatorio desde S/ 700)">
            <input inputMode="numeric" maxLength={8} value={parte.comprobante.docNumero} onChange={(e) => poner({ comprobante: { ...parte.comprobante, docNumero: e.target.value } })} className={`${claseInput} w-40!`} />
          </Campo>
        )}
        {parte.comprobante.tipo === 'FACTURA' && (
          <div className="grid gap-2 sm:grid-cols-[10rem_1fr]">
            <Campo etiqueta="RUC">
              <input inputMode="numeric" maxLength={11} value={parte.comprobante.docNumero} onChange={(e) => poner({ comprobante: { ...parte.comprobante, docNumero: e.target.value } })} className={claseInput} />
            </Campo>
            <Campo etiqueta="Razón social">
              <input value={parte.comprobante.razonSocial} onChange={(e) => poner({ comprobante: { ...parte.comprobante, razonSocial: e.target.value } })} className={claseInput} />
            </Campo>
          </div>
        )}
        {parte.comprobante.tipo !== 'NOTA_VENTA' && (
          <p className="text-xs text-stone-500">Se entrega nota de venta y la {parte.comprobante.tipo === 'BOLETA' ? 'boleta' : 'factura'} se emite en el sistema de facturación.</p>
        )}
      </div>
      {error && <p className="text-sm text-red-700">{error}</p>}
    </div>
  );
}
