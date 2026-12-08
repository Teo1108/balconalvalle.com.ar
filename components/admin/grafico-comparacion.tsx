'use client';

import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { MesComparado } from '@/lib/facturacion/indicadores';

const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const pesos = (n: number) => `$${n.toLocaleString('es-AR')}`;
const dolares = (n: number) => `US$ ${Math.round(n).toLocaleString('es-AR')}`;
const pesosCorto = (n: number) => (n >= 1_000_000 ? `$${(n / 1_000_000).toFixed(1)}M` : `$${Math.round(n / 1000)}k`);

export default function GraficoComparacion({ meses, anio }: { meses: MesComparado[]; anio: number }) {
  const datos = meses.map((m, i) => ({
    mes: MESES[i],
    actual: m.facturadoActual,
    anterior: m.facturadoAnterior,
    actualUsd: m.facturadoUsdActual,
    anteriorUsd: m.facturadoUsdAnterior,
  }));
  const hayUsd = meses.some((m) => m.facturadoUsdActual > 0 || m.facturadoUsdAnterior > 0);
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer>
        <BarChart data={datos} margin={{ top: 8, right: 8, left: 8, bottom: 8 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="mes" tick={{ fontSize: 12 }} />
          <YAxis yAxisId="ars" tickFormatter={pesosCorto} tick={{ fontSize: 12 }} width={56} />
          {hayUsd && <YAxis yAxisId="usd" orientation="right" tickFormatter={(v: number) => `US$${v}`} tick={{ fontSize: 12 }} width={64} />}
          <Tooltip formatter={(v: number, _n, item) => (String(item.dataKey).endsWith('Usd') ? dolares(v) : pesos(v))} />
          <Legend />
          <Bar yAxisId="ars" dataKey="anterior" name={String(anio - 1)} fill="#D4B896" radius={[4, 4, 0, 0]} />
          <Bar yAxisId="ars" dataKey="actual" name={String(anio)} fill="#7A2B1E" radius={[4, 4, 0, 0]} />
          {hayUsd && <Bar yAxisId="usd" dataKey="anteriorUsd" name={`${anio - 1} US$`} fill="#8fbcdb" radius={[4, 4, 0, 0]} />}
          {hayUsd && <Bar yAxisId="usd" dataKey="actualUsd" name={`${anio} US$`} fill="#1f5f8b" radius={[4, 4, 0, 0]} />}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
