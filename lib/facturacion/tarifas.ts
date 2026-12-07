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

export const TEMPORADAS = ['Alta', 'Media', 'Baja'] as const;

const capitalizar = (s: string) => s[0].toUpperCase() + s.slice(1);

// Formulario del admin: precio-<Temporada> y mes-1..mes-12 (valor = temporada).
// null si algún precio no es un entero > 0 o algún mes no tiene temporada válida.
export function tarifasDelFormulario(form: { get(k: string): unknown }): Tarifa[] | null {
  const tarifas: Tarifa[] = [];
  for (const temporada of TEMPORADAS) {
    const precio = Number(String(form.get(`precio-${temporada}`) ?? '').replace(/\./g, '').trim() || NaN);
    if (!Number.isInteger(precio) || precio <= 0) return null;
    tarifas.push({ temporada, meses: [], precioNoche: precio });
  }
  for (let mes = 1; mes <= 12; mes++) {
    const t = tarifas.find((x) => x.temporada === String(form.get(`mes-${mes}`) ?? ''));
    if (!t) return null;
    t.meses.push(mes);
  }
  return tarifas;
}

// Lista de precios por noche para Ellie, en orden Alta, Media, Baja.
export function textoTarifas(tarifas: Tarifa[]): string {
  return TEMPORADAS.map((nombre) => tarifas.find((t) => t.temporada === nombre))
    .filter((t): t is Tarifa => !!t)
    .map((t) => `${t.temporada} ${pesos(t.precioNoche)} por noche: ${[...t.meses].sort((a, b) => a - b).map((m) => MESES[m - 1]).join(', ')}.`)
    .join(' ');
}

export function camposTarifa(t: Tarifa): { Temporada: string; Meses: string[]; 'Precio por noche (ARS)': number } {
  return {
    Temporada: t.temporada,
    Meses: [...t.meses].sort((a, b) => a - b).map((m) => capitalizar(MESES[m - 1])),
    'Precio por noche (ARS)': t.precioNoche,
  };
}

export function tarifaDesdeAirtable(fields: Record<string, unknown>): Tarifa {
  const meses = ((fields.Meses as string[] | undefined) ?? []).map((m) => MESES.indexOf(m.toLowerCase()) + 1);
  return {
    temporada: String(fields.Temporada ?? ''),
    meses: meses.filter((m) => m > 0),
    precioNoche: Number(fields['Precio por noche (ARS)'] ?? 0),
  };
}
