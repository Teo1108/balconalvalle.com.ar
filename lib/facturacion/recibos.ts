// Recibos internos y pre-reservas de Ellie, leídos de Airtable.
import type { CabinId } from '@/lib/disponibilidad';
import { listar, TABLAS } from './airtable';
import type { FilaRecibo, PreReserva } from './reporte';

export const PIE_RECIBO = 'Comprobante interno. No válido como factura.';

export function siguienteNumero(existentes: string[]): string {
  const max = existentes.reduce((m, n) => {
    const match = n.match(/^REC-(\d+)$/);
    return match ? Math.max(m, Number(match[1])) : m;
  }, 0);
  return `REC-${String(max + 1).padStart(4, '0')}`;
}

export function reciboDesdeAirtable(r: { id: string; fields: Record<string, unknown> }): FilaRecibo {
  const f = r.fields;
  return {
    id: r.id,
    numero: String(f['Número'] ?? ''),
    fecha: String(f.Fecha ?? ''),
    huesped: String(f['Huésped'] ?? ''),
    cabana: f['Cabaña'] as CabinId,
    checkIn: String(f['Check-in'] ?? ''),
    checkOut: String(f['Check-out'] ?? ''),
    total: Number(f['Total (ARS)'] ?? 0),
    recibido: Number(f['Monto recibido (ARS)'] ?? 0),
    reservaUid: String(f['Reserva UID'] ?? ''),
  };
}

export async function leerRecibos(): Promise<FilaRecibo[]> {
  return (await listar<Record<string, unknown>>(TABLAS.recibos)).map(reciboDesdeAirtable);
}

// Fecha de Argentina (UTC-3) de un dateTime ISO de Airtable.
const fechaAR = (iso: string) => new Date(Date.parse(iso) - 3 * 60 * 60 * 1000).toISOString().slice(0, 10);

export async function leerPreReservas(): Promise<PreReserva[]> {
  const filas = await listar<Record<string, unknown>>(TABLAS.appointments);
  return filas
    .filter((r) => r.fields['Booking Status'] === 'pending_payment' && r.fields.starttime && r.fields.endtime)
    .map((r) => {
      const desc = String(r.fields.meetdescription ?? '');
      return {
        eventId: String(r.fields.eventId ?? ''),
        cabana: (desc.includes('cabania2') ? 'cabana2' : 'cabana1') as CabinId,
        checkIn: fechaAR(String(r.fields.starttime)),
        checkOut: fechaAR(String(r.fields.endtime)),
      };
    });
}
