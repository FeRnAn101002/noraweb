import StockDelDia from '../features/stock/StockDelDia';
import { Insignia } from '../components/ui';

export default function Cocina() {
  return (
    <div className="space-y-6">
      <StockDelDia modo="cocina" />
      <div className="rounded-xl border border-dashed border-stone-300 p-5 text-stone-500">
        <div className="flex items-center gap-2">
          <h2 className="font-semibold text-stone-700">Tablero de comandas</h2>
          <Insignia color="azul">Sprint 3</Insignia>
        </div>
        <p className="mt-1 text-sm">Aquí llegarán las comandas en tiempo real con aviso sonoro e impresión.</p>
      </div>
    </div>
  );
}
