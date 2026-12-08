'use client';

import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { Barra } from '@/lib/facturacion/reporte';
import { fechaAR } from '@/lib/fecha';

const pesos = (n: number) => `$${n.toLocaleString('es-AR')}`;
const dolares = (n: number) => `US$ ${Math.round(n).toLocaleString('es-AR')}`;
const pesosCorto = (n: number) => (n >= 1_000_000 ? `$${(n / 1_000_000).toFixed(1)}M` : `$${Math.round(n / 1000)}k`);

export default function GraficoFacturacion({ barras }: { barras: Barra[] }) {
  const hayUsd = barras.some((b) => b.realizadoUsd > 0 || b.aproxUsd > 0 || b.cobradoUsd > 0);
  if (barras.length === 0) {
    return <p className="py-16 text-center text-valle-dark/60">No hay datos en este período.</p>;
  }
  return (
    <div className="h-80 w-full">
      <ResponsiveContainer>
        <BarChart data={barras} margin={{ top: 8, right: 8, left: 8, bottom: 8 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="clave" tickFormatter={fechaAR} tick={{ fontSize: 12 }} />
          <YAxis yAxisId="ars" tickFormatter={pesosCorto} tick={{ fontSize: 12 }} width={56} />
          {hayUsd && <YAxis yAxisId="usd" orientation="right" tickFormatter={(v: number) => `US$${v}`} tick={{ fontSize: 12 }} width={64} />}
          <Tooltip labelFormatter={(l) => fechaAR(String(l))} formatter={(v: number, _n, item) => (String(item.dataKey).endsWith('Usd') ? dolares(v) : pesos(Math.round(v)))} />
          <Legend />
          <Bar yAxisId="ars" dataKey="realizado" name="Realizado" fill="#7A2B1E" radius={[4, 4, 0, 0]} />
          <Bar yAxisId="ars" dataKey="aprox" name="Pre-reservas y futuras (aprox.)" fill="#D4B896" radius={[4, 4, 0, 0]} />
          <Bar yAxisId="ars" dataKey="cobrado" name="Cobrado" fill="#3f7d58" radius={[4, 4, 0, 0]} />
          {hayUsd && <Bar yAxisId="usd" dataKey="realizadoUsd" name="Realizado US$" fill="#1f5f8b" radius={[4, 4, 0, 0]} />}
          {hayUsd && <Bar yAxisId="usd" dataKey="aproxUsd" name="Futuras US$" fill="#8fbcdb" radius={[4, 4, 0, 0]} />}
          {hayUsd && <Bar yAxisId="usd" dataKey="cobradoUsd" name="Cobrado US$" fill="#2f8f83" radius={[4, 4, 0, 0]} />}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
