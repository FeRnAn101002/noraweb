import { useState } from 'react';
import StockDelDia from '../features/stock/StockDelDia';
import TableroCocina from '../features/cocina/TableroCocina';

const PESTANAS = [
  { valor: 'comandas', texto: 'Comandas' },
  { valor: 'stock', texto: 'Stock del día' },
];

export default function Cocina() {
  const [pestana, setPestana] = useState('comandas');
  return (
    <div className="space-y-4">
      <nav className="flex gap-1 border-b border-stone-200 print:hidden" aria-label="Secciones de cocina">
        {PESTANAS.map((p) => (
          <button
            key={p.valor}
            onClick={() => setPestana(p.valor)}
            aria-pressed={pestana === p.valor}
            className={`-mb-px border-b-2 px-4 py-2 ${pestana === p.valor ? 'border-choclo-600 font-medium text-choclo-900' : 'border-transparent text-stone-600'}`}
          >
            {p.texto}
          </button>
        ))}
      </nav>
      {/* El tablero sigue montado en la otra pestaña para no perder avisos de comandas nuevas */}
      <div className={pestana === 'comandas' ? '' : 'hidden'}>
        <TableroCocina />
      </div>
      {pestana === 'stock' && <StockDelDia modo="cocina" />}
    </div>
  );
}
