'use client';

import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { MesComparado } from '@/lib/facturacion/indicadores';

const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const pesos = (n: number) => `$${n.toLocaleString('es-AR')}`;
const pesosCorto = (n: number) => (n >= 1_000_000 ? `$${(n / 1_000_000).toFixed(1)}M` : `$${Math.round(n / 1000)}k`);

export default function GraficoComparacion({ meses, anio }: { meses: MesComparado[]; anio: number }) {
  const datos = meses.map((m, i) => ({ mes: MESES[i], actual: m.facturadoActual, anterior: m.facturadoAnterior }));
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer>
        <BarChart data={datos} margin={{ top: 8, right: 8, left: 8, bottom: 8 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="mes" tick={{ fontSize: 12 }} />
          <YAxis tickFormatter={pesosCorto} tick={{ fontSize: 12 }} width={56} />
          <Tooltip formatter={(v: number) => pesos(v)} />
          <Legend />
          <Bar dataKey="anterior" name={String(anio - 1)} fill="#D4B896" radius={[4, 4, 0, 0]} />
          <Bar dataKey="actual" name={String(anio)} fill="#7A2B1E" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
