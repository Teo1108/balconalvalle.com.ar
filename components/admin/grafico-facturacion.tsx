'use client';

import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { Barra } from '@/lib/facturacion/reporte';

const pesos = (n: number) => `$${n.toLocaleString('es-AR')}`;
const pesosCorto = (n: number) => (n >= 1_000_000 ? `$${(n / 1_000_000).toFixed(1)}M` : `$${Math.round(n / 1000)}k`);

export default function GraficoFacturacion({ barras }: { barras: Barra[] }) {
  if (barras.length === 0) {
    return <p className="py-16 text-center text-valle-dark/60">No hay datos en este período.</p>;
  }
  return (
    <div className="h-80 w-full">
      <ResponsiveContainer>
        <BarChart data={barras} margin={{ top: 8, right: 8, left: 8, bottom: 8 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="clave" tick={{ fontSize: 12 }} />
          <YAxis tickFormatter={pesosCorto} tick={{ fontSize: 12 }} width={56} />
          <Tooltip formatter={(v: number) => pesos(v)} />
          <Legend />
          <Bar dataKey="realizado" name="Realizado" fill="#7A2B1E" radius={[4, 4, 0, 0]} />
          <Bar dataKey="aprox" name="Pre-reservas y futuras (aprox.)" fill="#D4B896" radius={[4, 4, 0, 0]} />
          <Bar dataKey="cobrado" name="Cobrado" fill="#3f7d58" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
