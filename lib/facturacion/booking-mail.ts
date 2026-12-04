// Resumen diario de llegadas de Booking ("Reservations with today's or
// tomorrow's arrival date"). Es el único mail de Booking que trae el nombre
// del huésped; con él se completa "Huésped" de las reservas de Booking, que
// por el calendario llegan sin nombre.
import type { CabinId } from '@/lib/disponibilidad';
import type { FilaReserva } from './sync';

export type LlegadaBooking = { reserva: string; huesped: string; checkIn: string; checkOut: string };

const MESES: Record<string, number> = {
  ene: 1, jan: 1, feb: 2, mar: 3, abr: 4, apr: 4, may: 5, jun: 6, jul: 7,
  ago: 8, aug: 8, sep: 9, set: 9, oct: 10, nov: 11, dic: 12, dec: 12,
};

const FECHA = String.raw`(\d{1,2})\s+([A-Za-zé]{3,4})\.?\s+(\d{4})`;
// número de reserva · (enlace opcional) · nombre · llegada · salida
const FILA = new RegExp(String.raw`\b(\d{10})\b\s*(?:<[^>]*>\s*)?(.+?)\s+${FECHA}\s+${FECHA}`, 'g');

function fecha(dia: string, mes: string, anio: string): string | null {
  const m = MESES[mes.toLowerCase().slice(0, 3)];
  if (!m) return null;
  return `${anio}-${String(m).padStart(2, '0')}-${dia.padStart(2, '0')}`;
}

export function parsearLlegadas(texto: string): LlegadaBooking[] {
  const plano = texto.replace(/\s+/g, ' ');
  const lista: LlegadaBooking[] = [];
  for (const m of Array.from(plano.matchAll(FILA))) {
    const checkIn = fecha(m[3], m[4], m[5]);
    const checkOut = fecha(m[6], m[7], m[8]);
    const huesped = m[2].trim();
    if (checkIn && checkOut && huesped) lista.push({ reserva: m[1], huesped, checkIn, checkOut });
  }
  return lista;
}

// Cada cabaña es un aviso distinto en Booking; el nombre del aviso aparece en el mail.
export function cabanaDelMail(texto: string): CabinId | undefined {
  const plano = texto.replace(/\s+/g, ' ').toLowerCase();
  if (plano.includes('preciosa casa con terraza')) return 'cabana2';
  if (plano.includes('balcon al valle grande') || plano.includes('balcón al valle grande')) return 'cabana1';
  return undefined;
}

// Busca la reserva de Booking con esas mismas fechas (y de esa cabaña, si el
// mail la dice). Si hay más de una, no adivina: queda para cargar a mano.
export function planificarHuespedesBooking(
  reservas: FilaReserva[],
  llegadas: LlegadaBooking[],
  cabana?: CabinId,
): { actualizar: Array<{ id: string; huesped: string }>; ambiguas: string[]; sinReserva: string[] } {
  const actualizar: Array<{ id: string; huesped: string }> = [];
  const ambiguas: string[] = [];
  const sinReserva: string[] = [];
  for (const l of llegadas) {
    const candidatas = reservas.filter(
      (r) =>
        r.origen === 'Booking' &&
        r.estado !== 'Cancelada' &&
        (!cabana || r.cabana === cabana) &&
        r.checkIn === l.checkIn &&
        r.checkOut === l.checkOut,
    );
    if (candidatas.length === 0) sinReserva.push(l.reserva);
    else if (candidatas.length > 1) ambiguas.push(l.reserva);
    else if (candidatas[0].id && candidatas[0].huesped !== l.huesped) actualizar.push({ id: candidatas[0].id, huesped: l.huesped });
  }
  return { actualizar, ambiguas, sinReserva };
}
