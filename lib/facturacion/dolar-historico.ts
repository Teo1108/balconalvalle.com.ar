// Dólar oficial histórico (argentinadatos.com): valor de venta del día del check-in,
// o del día hábil anterior si ese día no hubo cotización.
export const URL_DOLAR_OFICIAL = 'https://api.argentinadatos.com/v1/cotizaciones/dolares/oficial';

export type CotizacionDia = { fecha: string; compra: number; venta: number };
export type CotizacionUsada = { fecha: string; valor: number };

// Si el último dato anterior está a más de estos días, no se usa (falta de datos, no fin de semana).
const MAX_DIAS_ATRAS = 7;

const DIA_MS = 24 * 60 * 60 * 1000;

// Mapa fecha → valor más alto del día (venta; compra si viniera mayor).
export function indicePorFecha(serie: CotizacionDia[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const c of serie) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(c?.fecha))) continue;
    const v = Math.max(Number(c.venta) || 0, Number(c.compra) || 0);
    if (v > 0) m.set(c.fecha, Math.max(m.get(c.fecha) ?? 0, v));
  }
  return m;
}

export function cotizacionDelDia(indice: Map<string, number>, fecha: string): CotizacionUsada | null {
  const base = Date.parse(`${fecha}T00:00:00Z`);
  if (!Number.isFinite(base)) return null;
  for (let d = 0; d <= MAX_DIAS_ATRAS; d++) {
    const f = new Date(base - d * DIA_MS).toISOString().slice(0, 10);
    const v = indice.get(f);
    if (v) return { fecha: f, valor: v };
  }
  return null;
}

// Dólar de hoy para estimar; null si la API falla o tarda (las pantallas siguen sin él).
export async function dolarDeHoy(hoy: string): Promise<number | null> {
  try {
    const serie = await Promise.race([
      leerSerieDolarOficial(),
      new Promise<never>((_, rechazar) => setTimeout(() => rechazar(new Error('demoró más de 4 s')), 4000)),
    ]);
    return cotizacionDelDia(indicePorFecha(serie), hoy)?.valor ?? null;
  } catch (e) {
    console.error('[dolar-de-hoy]', e);
    return null;
  }
}

// Pide la serie desde el servidor; Next la cachea 6 h.
export async function leerSerieDolarOficial(): Promise<CotizacionDia[]> {
  const res = await fetch(URL_DOLAR_OFICIAL, { next: { revalidate: 6 * 60 * 60 } });
  if (!res.ok) throw new Error(`argentinadatos respondió ${res.status}`);
  const datos = await res.json();
  if (!Array.isArray(datos)) throw new Error('argentinadatos devolvió un formato inesperado');
  return datos as CotizacionDia[];
}
