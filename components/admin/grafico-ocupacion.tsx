'use client';

import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

type Mes = { mes: string; cabana1: number; cabana2: number };

export default function GraficoOcupacion({ meses, cabanas }: { meses: Mes[]; cabanas: Array<'cabana1' | 'cabana2'> }) {
  if (meses.length === 0) return <p className="py-10 text-center text-valle-dark/60">No hay datos en este período.</p>;
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer>
        <BarChart data={meses} margin={{ top: 8, right: 8, left: 0, bottom: 8 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="mes" tick={{ fontSize: 12 }} />
          <YAxis domain={[0, 100]} tickFormatter={(v: number) => `${v}%`} tick={{ fontSize: 12 }} width={44} />
          <Tooltip formatter={(v: number) => `${v}%`} />
          <Legend />
          {cabanas.includes('cabana1') && <Bar dataKey="cabana1" name="Cabaña 1" fill="#7A2B1E" radius={[4, 4, 0, 0]} />}
          {cabanas.includes('cabana2') && <Bar dataKey="cabana2" name="Cabaña 2" fill="#D4B896" radius={[4, 4, 0, 0]} />}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
