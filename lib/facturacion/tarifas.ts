// Precios por temporada. Regla (igual que Ellie): precio por noche del mes de
// check-in × cantidad de noches, aunque la estadía cruce de mes.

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
  return { noches: n, total: n * precioNoche(checkIn, tarifas) };
}

export function tarifaDesdeAirtable(fields: Record<string, unknown>): Tarifa {
  const meses = ((fields.Meses as string[] | undefined) ?? []).map((m) => MESES.indexOf(m.toLowerCase()) + 1);
  return {
    temporada: String(fields.Temporada ?? ''),
    meses: meses.filter((m) => m > 0),
    precioNoche: Number(fields['Precio por noche (ARS)'] ?? 0),
  };
}
