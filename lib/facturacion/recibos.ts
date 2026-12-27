// Recibos internos (Airtable) y pre-reservas de Ellie.
import { parseIcsEvents, type CabinId } from '@/lib/disponibilidad';
import { listar, TABLAS } from './airtable';
import type { FilaRecibo, PreReserva } from './reporte';
import type { FilaReserva } from './sync';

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

// Fuente actual: los calendarios "pre-reservas cabaña1/2" de Google.
const FEEDS_PRERESERVA: Array<[CabinId, string | undefined]> = [
  ['cabana1', process.env.ICAL_PRERESERVA_CABANA1],
  ['cabana2', process.env.ICAL_PRERESERVA_CABANA2],
  // Sin calendario cargado no se agrega: contaría como calendario caído.
  ...(process.env.ICAL_PRERESERVA_CABANA3 ? [['cabana3', process.env.ICAL_PRERESERVA_CABANA3] as [CabinId, string]] : []),
];

export function preReservasDesdeIcs(ics: string, cabana: CabinId): PreReserva[] {
  return parseIcsEvents(ics).map((e) => ({ eventId: e.uid, cabana, checkIn: e.start, checkOut: e.end }));
}

// fallo = algún calendario de pre-reservas no respondió (no se puede saber
// cuáles desaparecieron, así que no hay que marcar ninguna como vencida).
export async function leerPreReservasConEstado(): Promise<{ lista: PreReserva[]; fallo: boolean }> {
  let fallo = false;
  const porCabana = await Promise.all(
    FEEDS_PRERESERVA.map(async ([cabana, url]) => {
      if (!url) {
        fallo = true;
        return [];
      }
      try {
        const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(10000) });
        if (!res.ok) throw new Error(`iCal ${res.status}`);
        return preReservasDesdeIcs(await res.text(), cabana);
      } catch (err) {
        console.error(`[pre-reservas] ${cabana}:`, err);
        fallo = true;
        return [];
      }
    }),
  );
  return { lista: porCabana.flat(), fallo };
}

export async function leerPreReservas(): Promise<PreReserva[]> {
  return (await leerPreReservasConEstado()).lista;
}

// Fuente alternativa (desactivada): Airtable, Appointments en pending_payment.
export async function leerPreReservasAirtable(): Promise<PreReserva[]> {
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

// Reservas a las que se les puede emitir recibo: futuras, terminadas hace
// menos de 30 días, o terminadas con saldo pendiente. Nunca canceladas ni pagadas/saldadas.
export function reservasParaRecibo(reservas: FilaReserva[], recibos: FilaRecibo[], hoy: string): FilaReserva[] {
  const hace30 = new Date(Date.parse(`${hoy}T00:00:00Z`) - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const recibido = (uid: string) => recibos.filter((r) => r.reservaUid === uid).reduce((s, r) => s + r.recibido, 0);
  return reservas
    .filter((r) => {
      if (r.estado === 'Cancelada' || r.pagada) return false;
      if (r.estado === 'Futura' || r.checkOut >= hace30) return true;
      const pagos = recibos.filter((x) => x.reservaUid === r.uid);
      return pagos.length > 0 && recibido(r.uid) < r.precio;
    })
    .sort((a, b) => a.checkOut.localeCompare(b.checkOut));
}

// Lo que falta pagar de una reserva: total menos las señas/pagos ya registrados.
export function saldoDeReserva(reserva: { uid: string; precio: number }, recibos: FilaRecibo[]): number {
  const pagado = recibos.filter((r) => r.reservaUid === reserva.uid).reduce((s, r) => s + r.recibido, 0);
  return Math.max(0, reserva.precio - pagado);
}

// Saldo pendiente total: lo que falta de cada reserva de "Reservas para cobrar".
export function saldoPendiente(reservas: FilaReserva[], recibos: FilaRecibo[], hoy: string): number {
  return reservasParaRecibo(reservas, recibos, hoy).reduce((s, r) => s + saldoDeReserva(r, recibos), 0);
}

// Cambiar la seña de una reserva desde /admin: corrige el primer recibo (la
// seña) o, si no hay ninguno, crea uno.
// "Recibido" del botón Modificar: lleva la suma de los recibos al monto pedido.
// Si sube, un recibo nuevo por la diferencia; si baja, achica (o borra) desde
// el último recibo hacia atrás.
export function planRecibido(
  monto: number,
  recibosDeLaReserva: FilaRecibo[],
): { crear?: number; actualizar: Array<{ id: string; monto: number }>; borrar: string[] } {
  const plan = { actualizar: [] as Array<{ id: string; monto: number }>, borrar: [] as string[] };
  const actual = recibosDeLaReserva.reduce((s, r) => s + r.recibido, 0);
  if (monto > actual) return { crear: monto - actual, ...plan };
  let sobra = actual - monto;
  const delUltimo = [...recibosDeLaReserva].sort((a, b) => b.numero.localeCompare(a.numero));
  for (const r of delUltimo) {
    if (sobra <= 0 || !r.id) continue;
    if (r.recibido <= sobra) {
      plan.borrar.push(r.id);
      sobra -= r.recibido;
    } else {
      plan.actualizar.push({ id: r.id, monto: r.recibido - sobra });
      sobra = 0;
    }
  }
  return plan;
}

export function planSena(
  _uid: string,
  monto: number,
  recibosDeLaReserva: FilaRecibo[],
): { crear?: true; actualizarId?: string; monto?: number } {
  if (recibosDeLaReserva.length === 0) return monto > 0 ? { crear: true } : {};
  const primero = recibosDeLaReserva.reduce((a, b) => (b.numero < a.numero ? b : a));
  if (primero.recibido === monto || !primero.id) return {};
  return { actualizarId: primero.id, monto };
}
