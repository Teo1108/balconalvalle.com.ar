'use client';

import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { CabinId } from '@/lib/disponibilidad';
import { fechaAR } from '@/lib/fecha';

type Mes = { mes: string } & Record<CabinId, number | null>;

const NOMBRE: Record<CabinId, string> = { cabana1: 'Cabaña 1', cabana2: 'Cabaña 2', cabana3: 'Cabaña 3' };
const COLOR: Record<CabinId, string> = { cabana1: '#7A2B1E', cabana2: '#D4B896', cabana3: '#3f7d58' };

export default function GraficoOcupacion({ meses, cabanas }: { meses: Mes[]; cabanas: CabinId[] }) {
  if (meses.length === 0) return <p className="py-10 text-center text-valle-dark/60">No hay datos en este período.</p>;
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer>
        <BarChart data={meses} margin={{ top: 8, right: 8, left: 0, bottom: 8 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="mes" tickFormatter={fechaAR} tick={{ fontSize: 12 }} />
          <YAxis domain={[0, 100]} tickFormatter={(v: number) => `${v}%`} tick={{ fontSize: 12 }} width={44} />
          <Tooltip labelFormatter={(l) => fechaAR(String(l))} formatter={(v: number) => `${v}%`} />
          <Legend />
          {cabanas.map((c) => (
            <Bar key={c} dataKey={c} name={NOMBRE[c]} fill={COLOR[c]} radius={[4, 4, 0, 0]} />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
