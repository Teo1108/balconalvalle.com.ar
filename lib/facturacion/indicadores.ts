// Indicadores de ocupación a partir de las reservas sincronizadas.
// Se cuentan noches: una reserva 10→12 ocupa las noches del 10 y del 11.
import { abiertaEn, CABIN_IDS, porCabana, type CabinId } from '@/lib/disponibilidad';
import { claveDe, enDolares, type Agrupacion } from './reporte';
import type { FilaReserva } from './sync';

const DIA_MS = 24 * 60 * 60 * 1000;

const sumarDias = (fecha: string, dias: number) =>
  new Date(Date.parse(`${fecha}T00:00:00Z`) + dias * DIA_MS).toISOString().slice(0, 10);
const redondear1 = (n: number) => Math.round(n * 10) / 10;
const vigentes = (reservas: FilaReserva[]) => reservas.filter((r) => r.estado !== 'Cancelada');

export function fechasEntre(desde: string, hasta: string): string[] {
  const lista: string[] = [];
  for (let d = desde; d <= hasta; d = sumarDias(d, 1)) lista.push(d);
  return lista;
}

// Noches ocupadas por cabaña (un Set evita contar dos veces reservas superpuestas).
export function nochesOcupadas(reservas: FilaReserva[]): Record<CabinId, Set<string>> {
  const ocupadas = porCabana(() => new Set<string>());
  for (const r of vigentes(reservas)) {
    for (let d = r.checkIn; d < r.checkOut; d = sumarDias(d, 1)) ocupadas[r.cabana].add(d);
  }
  return ocupadas;
}

// % ocupado por cabaña en un período; null si la cabaña todavía no existía.
export type OcupacionPeriodo = { mes: string } & Record<CabinId, number | null>;

export function ocupacionPorMes(p: {
  reservas: FilaReserva[];
  desde: string;
  hasta: string;
  cabana?: CabinId;
  agrupacion?: Agrupacion; // día, semana o mes (por defecto mes), como el filtro de /admin
}): { meses: OcupacionPeriodo[]; total: number } {
  const ocupadas = nochesOcupadas(p.reservas);
  const consideradas = p.cabana ? [p.cabana] : CABIN_IDS;
  const porMes = new Map<string, string[]>();
  for (const d of fechasEntre(p.desde, p.hasta)) {
    const clave = claveDe(d, p.agrupacion ?? 'mes');
    porMes.set(clave, [...(porMes.get(clave) ?? []), d]);
  }

  let ocupadasTotal = 0;
  let disponiblesTotal = 0;
  const meses = Array.from(porMes.entries()).map(([mes, dias]) => {
    // Solo cuentan las noches en que la cabaña ya existía; sin ninguna, null.
    const pct = (c: CabinId) => {
      const abiertos = dias.filter((d) => abiertaEn(c, d));
      if (abiertos.length === 0) return null;
      const n = abiertos.filter((d) => ocupadas[c].has(d)).length;
      if (consideradas.includes(c)) {
        ocupadasTotal += n;
        disponiblesTotal += abiertos.length;
      }
      return redondear1((n / abiertos.length) * 100);
    };
    return { mes, ...porCabana(pct) };
  });
  return { meses, total: disponiblesTotal ? redondear1((ocupadasTotal / disponiblesTotal) * 100) : 0 };
}

// enVivo: noches ocupadas leídas de los calendarios, además de lo guardado en Airtable.
export function nochesLibres(
  reservas: FilaReserva[],
  hoy: string,
  dias = 30,
  enVivo: Partial<Record<CabinId, string[]>> = {},
): Record<CabinId, string[]> {
  const ocupadas = nochesOcupadas(reservas);
  for (const c of CABIN_IDS) for (const d of enVivo[c] ?? []) ocupadas[c].add(d);
  const fechas = fechasEntre(hoy, sumarDias(hoy, dias - 1));
  return porCabana((c) => fechas.filter((d) => abiertaEn(c, d) && !ocupadas[c].has(d)));
}

export function huecos(
  reservas: FilaReserva[],
  hoy: string,
  dias = 90,
  maxNoches = 2,
): Array<{ cabana: CabinId; desde: string; hasta: string; noches: number }> {
  const limite = sumarDias(hoy, dias);
  const resultado: Array<{ cabana: CabinId; desde: string; hasta: string; noches: number }> = [];
  for (const cabana of CABIN_IDS) {
    const ordenadas = vigentes(reservas)
      .filter((r) => r.cabana === cabana)
      .sort((a, b) => a.checkIn.localeCompare(b.checkIn));
    let finHastaAhora = '';
    for (const r of ordenadas) {
      if (finHastaAhora && r.checkIn > finHastaAhora && finHastaAhora >= hoy && r.checkIn <= limite) {
        const noches = Math.round((Date.parse(r.checkIn) - Date.parse(finHastaAhora)) / DIA_MS);
        if (noches <= maxNoches) resultado.push({ cabana, desde: finHastaAhora, hasta: r.checkIn, noches });
      }
      if (r.checkOut > finHastaAhora) finHastaAhora = r.checkOut;
    }
  }
  return resultado.sort((a, b) => a.desde.localeCompare(b.desde));
}

export function estadiaPromedio(reservas: FilaReserva[], desde: string, hasta: string, cabana?: CabinId): number {
  const enRango = vigentes(reservas).filter(
    (r) => r.checkIn >= desde && r.checkIn <= hasta && (!cabana || r.cabana === cabana),
  );
  if (enRango.length === 0) return 0;
  return redondear1(enRango.reduce((s, r) => s + r.noches, 0) / enRango.length);
}

export type MesComparado = {
  mes: string; // '01'..'12'
  nochesActual: number;
  nochesAnterior: number;
  facturadoActual: number;
  facturadoAnterior: number;
  facturadoUsdActual: number; // reservas con monto real en USD y sin pesos (sin convertir)
  facturadoUsdAnterior: number;
};

// Mes a mes: noches ocupadas y facturado (precio guardado por noche) del año
// elegido contra el anterior. Una estadía que cruza de mes o de año reparte sus noches.
export function comparacionAnual(reservas: FilaReserva[], anio: number, cabana?: CabinId): MesComparado[] {
  const meses: MesComparado[] = Array.from({ length: 12 }, (_, i) => ({
    mes: String(i + 1).padStart(2, '0'),
    nochesActual: 0,
    nochesAnterior: 0,
    facturadoActual: 0,
    facturadoAnterior: 0,
    facturadoUsdActual: 0,
    facturadoUsdAnterior: 0,
  }));
  for (const r of vigentes(reservas)) {
    if (cabana && r.cabana !== cabana) continue;
    const usd = enDolares(r);
    const porNoche = r.noches > 0 ? (usd ? r.montoUsd! : r.precio) / r.noches : 0;
    for (let d = r.checkIn; d < r.checkOut; d = sumarDias(d, 1)) {
      const a = Number(d.slice(0, 4));
      const m = meses[Number(d.slice(5, 7)) - 1];
      if (a === anio) {
        m.nochesActual += 1;
        if (usd) m.facturadoUsdActual += porNoche;
        else m.facturadoActual += porNoche;
      } else if (a === anio - 1) {
        m.nochesAnterior += 1;
        if (usd) m.facturadoUsdAnterior += porNoche;
        else m.facturadoAnterior += porNoche;
      }
    }
  }
  const centavos = (n: number) => Math.round(n * 100) / 100;
  return meses.map((m) => ({
    ...m,
    facturadoActual: Math.round(m.facturadoActual),
    facturadoAnterior: Math.round(m.facturadoAnterior),
    facturadoUsdActual: centavos(m.facturadoUsdActual),
    facturadoUsdAnterior: centavos(m.facturadoUsdAnterior),
  }));
}
