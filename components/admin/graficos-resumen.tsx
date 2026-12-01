'use client';

import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

const pesos = (n: number) => `$${n.toLocaleString('es-AR')}`;
const pesosCorto = (n: number) => (n >= 1_000_000 ? `$${(n / 1_000_000).toFixed(1)}M` : `$${Math.round(n / 1000)}k`);

// Facturado acumulado día a día en el mes.
export function LineaAcumulada({ datos }: { datos: Array<{ dia: string; acumulado: number }> }) {
  return (
    <div className="h-20 w-full">
      <ResponsiveContainer>
        <AreaChart data={datos} margin={{ top: 4, right: 4, left: 4, bottom: 0 }}>
          <defs>
            <linearGradient id="arena" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#D4B896" stopOpacity={0.7} />
              <stop offset="100%" stopColor="#D4B896" stopOpacity={0} />
            </linearGradient>
          </defs>
          <Tooltip
            formatter={(v: number) => [pesos(v), 'Acumulado']}
            labelFormatter={(_, p) => (p?.[0] ? `Día ${String(p[0].payload.dia).slice(8)}` : '')}
          />
          <Area type="monotone" dataKey="acumulado" stroke="#7A2B1E" strokeWidth={2} fill="url(#arena)" dot={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

// Facturado del mes por cabaña: realizado, aprox. y cobrado.
export function BarrasPorCabana({ datos }: { datos: Array<{ nombre: string; realizado: number; aprox: number; cobrado: number }> }) {
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer>
        <BarChart data={datos} margin={{ top: 8, right: 8, left: 8, bottom: 0 }} barCategoryGap="25%">
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e8dccb" />
          <XAxis dataKey="nombre" tick={{ fontSize: 13 }} axisLine={false} tickLine={false} />
          <YAxis tickFormatter={pesosCorto} tick={{ fontSize: 12 }} width={56} axisLine={false} tickLine={false} />
          <Tooltip formatter={(v: number) => pesos(v)} cursor={{ fill: '#FAF6F0' }} />
          <Legend iconType="circle" />
          <Bar dataKey="realizado" name="Realizado" fill="#7A2B1E" radius={[6, 6, 0, 0]} />
          <Bar dataKey="aprox" name="Futuras (aprox.)" fill="#D4B896" radius={[6, 6, 0, 0]} />
          <Bar dataKey="cobrado" name="Cobrado" fill="#3f7d58" radius={[6, 6, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
