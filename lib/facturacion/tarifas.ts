// Precios por temporada. Cada noche se cobra con el precio de su propio mes:
// una estadía que cruza de mes suma noches con precios distintos.

export type Tarifa = { temporada: string; meses: number[]; precioNoche: number };

const MESES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];

const DIA_MS = 24 * 60 * 60 * 1000;

export function noches(checkIn: string, checkOut: string): number {
  return Math.round((Date.parse(`${checkOut}T00:00:00Z`) - Date.parse(`${checkIn}T00:00:00Z`)) / DIA_MS);
}

export function precioNoche(checkIn: string, tarifas: Tarifa[]): number {
  const mes = Number(checkIn.slice(5, 7));
  const tarifa = tarifas.find((t) => t.meses.includes(mes));
  if (!tarifa) throw new Error(`No hay tarifa para el mes ${mes}`);
  return tarifa.precioNoche;
}

export function precioEstadia(
  checkIn: string,
  checkOut: string,
  tarifas: Tarifa[],
): { noches: number; total: number } {
  const n = noches(checkIn, checkOut);
  let total = 0;
  for (let i = 0; i < n; i++) {
    const noche = new Date(Date.parse(`${checkIn}T00:00:00Z`) + i * DIA_MS).toISOString().slice(0, 10);
    total += precioNoche(noche, tarifas);
  }
  return { noches: n, total };
}

export type Desglose = {
  noches: number;
  total: number;
  tramos: { mes: string; noches: number; precioNoche: number; subtotal: number }[];
  texto: string;
};

const pesos = (n: number) => `$${n.toLocaleString('es-AR')}`;

// Total con desglose por mes, listo para que Ellie lo repita tal cual.
export function desglosePrecio(checkIn: string, checkOut: string, tarifas: Tarifa[]): Desglose {
  const n = noches(checkIn, checkOut);
  const tramos: Desglose['tramos'] = [];
  for (let i = 0; i < n; i++) {
    const noche = new Date(Date.parse(`${checkIn}T00:00:00Z`) + i * DIA_MS).toISOString().slice(0, 10);
    const mes = MESES[Number(noche.slice(5, 7)) - 1];
    const precio = precioNoche(noche, tarifas);
    const ultimo = tramos[tramos.length - 1];
    if (ultimo && ultimo.mes === mes && ultimo.precioNoche === precio) {
      ultimo.noches++;
      ultimo.subtotal += precio;
    } else tramos.push({ mes, noches: 1, precioNoche: precio, subtotal: precio });
  }
  const total = tramos.reduce((s, t) => s + t.subtotal, 0);
  const detalle = tramos.map((t) => `${t.mes} ${t.noches} × ${pesos(t.precioNoche)} = ${pesos(t.subtotal)}`).join('; ');
  return { noches: n, total, tramos, texto: `${n} noches: ${detalle}. Total ${pesos(total)}.` };
}

export function tarifaDesdeAirtable(fields: Record<string, unknown>): Tarifa {
  const meses = ((fields.Meses as string[] | undefined) ?? []).map((m) => MESES.indexOf(m.toLowerCase()) + 1);
  return {
    temporada: String(fields.Temporada ?? ''),
    meses: meses.filter((m) => m > 0),
    precioNoche: Number(fields['Precio por noche (ARS)'] ?? 0),
  };
}
