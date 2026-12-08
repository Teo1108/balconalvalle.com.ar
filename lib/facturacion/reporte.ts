// Reporte de facturación por día, semana o mes. Todo se calcula acá, con
// código: realizado (noches pasadas), aprox. (noches futuras y pre-reservas)
// y cobrado (recibos).
import type { CabinId } from '@/lib/disponibilidad';
import type { FilaReserva } from './sync';
import { precioNoche, type Tarifa } from './tarifas';

export type Agrupacion = 'dia' | 'semana' | 'mes';

export type FilaRecibo = {
  id?: string;
  numero: string;
  fecha: string;
  huesped: string;
  cabana: CabinId;
  checkIn: string;
  checkOut: string;
  total: number;
  recibido: number;
  reservaUid: string;
};

// Pre-reserva de Ellie con la seña sin pagar (Appointments, pending_payment).
export type PreReserva = { eventId: string; cabana: CabinId; checkIn: string; checkOut: string };

// Los montos en USD van aparte (sin convertir): reservas con Monto (USD) real y sin Monto (ARS).
export type Barra = { clave: string; realizado: number; aprox: number; cobrado: number; realizadoUsd: number; aproxUsd: number; cobradoUsd: number };
export type Totales = {
  realizado: number;
  aprox: number;
  cobrado: number;
  saldoPendiente: number;
  realizadoUsd: number;
  aproxUsd: number;
  cobradoUsd: number;
  saldoPendienteUsd: number;
};

// Reserva en dólares ya cobrada: marcada como pagada, o de Booking ya realizada (Booking cobra al huésped).
export const usdCobrado = (r: FilaReserva) => r.pagada === true || (r.origen === 'Booking' && r.estado === 'Realizada');

// Regla: toda reserva cuenta en pesos con su precio (Monto (ARS), la nota o Tarifas).
// Solo si no tiene ningún precio en pesos y sí Monto (USD) (ej. Booking importada sin
// convertir), cuenta aparte en dólares. Un Monto (ARS) en 0 cuenta como no cargado.
// Para pasarlas a pesos: Tools → Pasar USD a pesos.
export const enDolares = (r: FilaReserva) => (r.montoUsd ?? 0) > 0 && !((r.montoArs ?? 0) > 0) && !(r.precio > 0);

const DIA_MS = 24 * 60 * 60 * 1000;
const centavos = (n: number) => Math.round(n * 100) / 100;

function sumarDias(fecha: string, dias: number): string {
  return new Date(Date.parse(`${fecha}T00:00:00Z`) + dias * DIA_MS).toISOString().slice(0, 10);
}

export function claveDe(fecha: string, agrupacion: Agrupacion): string {
  if (agrupacion === 'mes') return fecha.slice(0, 7);
  if (agrupacion === 'dia') return fecha;
  const diaSemana = new Date(`${fecha}T00:00:00Z`).getUTCDay(); // 0 = domingo
  return sumarDias(fecha, -((diaSemana + 6) % 7)); // lunes de esa semana
}

// Un mes sin tarifa no rompe el reporte: esas noches valen 0.
function precioSeguro(checkIn: string, tarifas: Tarifa[]): number {
  try {
    return precioNoche(checkIn, tarifas);
  } catch {
    return 0;
  }
}

function nochesDe(checkIn: string, checkOut: string): string[] {
  const lista: string[] = [];
  for (let d = checkIn; d < checkOut; d = sumarDias(d, 1)) lista.push(d);
  return lista;
}

export function armarReporte(p: {
  reservas: FilaReserva[];
  preReservas: PreReserva[];
  recibos: FilaRecibo[];
  tarifas: Tarifa[];
  desde: string;
  hasta: string;
  agrupacion: Agrupacion;
  hoy: string;
  cabana?: CabinId;
}): { barras: Barra[]; totales: Totales } {
  const deLaCabana = <T extends { cabana: CabinId }>(x: T) => !p.cabana || x.cabana === p.cabana;
  const enRango = (fecha: string) => fecha >= p.desde && fecha <= p.hasta;
  const baldes = new Map<string, Barra>();
  const balde = (fecha: string) => {
    const clave = claveDe(fecha, p.agrupacion);
    if (!baldes.has(clave)) baldes.set(clave, { clave, realizado: 0, aprox: 0, cobrado: 0, realizadoUsd: 0, aproxUsd: 0, cobradoUsd: 0 });
    return baldes.get(clave)!;
  };

  // Reservas: precio guardado al sincronizar (no cambia si después suben las tarifas).
  const reservas = p.reservas.filter((r) => r.estado !== 'Cancelada' && deLaCabana(r));
  // Las de dólares cuentan solo en USD con el monto real (no el aproximado de Tarifas).
  for (const r of reservas) {
    const usd = enDolares(r);
    const total = usd ? r.montoUsd! : r.precio;
    const precio = r.noches > 0 ? total / r.noches : 0;
    for (const noche of nochesDe(r.checkIn, r.checkOut)) {
      if (!enRango(noche)) continue;
      const b = balde(noche);
      const k = noche < p.hoy ? (usd ? 'realizadoUsd' : 'realizado') : usd ? 'aproxUsd' : 'aprox';
      b[k] += precio;
    }
  }

  // Pre-reservas: solo noches futuras y siempre aprox. (pueden no pagarse nunca).
  // El UID de Google Calendar es "<eventId>@google.com".
  const uids = new Set(p.reservas.map((r) => r.uid.replace(/@google\.com$/, '')));
  // Si la pre-reserva ya se pagó, la reserva aparece en el calendario de la
  // cabaña con las mismas fechas: se cuenta una sola vez.
  const yaReservada = (pre: PreReserva) =>
    reservas.some((r) => r.cabana === pre.cabana && r.checkIn < pre.checkOut && pre.checkIn < r.checkOut);
  for (const pre of p.preReservas.filter(deLaCabana)) {
    if (uids.has(pre.eventId) || yaReservada(pre)) continue;
    for (const noche of nochesDe(pre.checkIn, pre.checkOut)) {
      if (enRango(noche) && noche >= p.hoy) balde(noche).aprox += precioSeguro(noche, p.tarifas);
    }
  }

  // Lo cobrado de una reserva cancelada cuenta como cobrado, pero no deja saldo.
  const canceladas = new Set(p.reservas.filter((r) => r.estado === 'Cancelada').map((r) => r.uid));
  const recibos = p.recibos.filter(deLaCabana);
  for (const rec of recibos) if (enRango(rec.fecha)) balde(rec.fecha).cobrado += rec.recibido;

  // Reserva marcada como pagada: lo que falta para el total (precio guardado
  // menos la seña de los recibos) se cuenta cobrado el día del check-in.
  const pagadas = new Set<string>();
  for (const r of reservas.filter((x) => x.pagada)) {
    pagadas.add(r.uid); // pagada: sus recibos no dejan saldo (también las de dólares)
    if (enDolares(r)) continue; // su total va en Cobrado US$
    const sena = p.recibos.filter((x) => x.reservaUid === r.uid).reduce((s, x) => s + x.recibido, 0);
    const resto = r.precio - sena;
    if (resto > 0 && enRango(r.checkIn)) balde(r.checkIn).cobrado += resto;
  }

  // Dólares cobrados: el total de la reserva, el día del check-in. El resto queda como saldo (todas las fechas).
  let saldoPendienteUsd = 0;
  for (const r of reservas.filter(enDolares)) {
    if (!usdCobrado(r)) saldoPendienteUsd += r.montoUsd!;
    else if (enRango(r.checkIn)) balde(r.checkIn).cobradoUsd += r.montoUsd!;
  }

  const redondear = (b: Barra): Barra => ({
    ...b,
    realizado: Math.round(b.realizado),
    aprox: Math.round(b.aprox),
    cobrado: Math.round(b.cobrado),
    realizadoUsd: centavos(b.realizadoUsd),
    aproxUsd: centavos(b.aproxUsd),
    cobradoUsd: centavos(b.cobradoUsd),
  });
  const barras = Array.from(baldes.values()).map(redondear).sort((a, b) => a.clave.localeCompare(b.clave));
  const sumar = (k: Exclude<keyof Barra, 'clave'>) => centavos(barras.reduce((s, b) => s + b[k], 0));

  return {
    barras,
    totales: {
      realizado: sumar('realizado'),
      aprox: sumar('aprox'),
      cobrado: sumar('cobrado'),
      realizadoUsd: sumar('realizadoUsd'),
      aproxUsd: sumar('aproxUsd'),
      cobradoUsd: sumar('cobradoUsd'),
      saldoPendienteUsd: centavos(saldoPendienteUsd),
      saldoPendiente: saldoPendiente(recibos.filter((r) => !canceladas.has(r.reservaUid) && !pagadas.has(r.reservaUid))),
    },
  };
}

// Por reserva: total del último recibo menos todo lo recibido (mínimo 0).
export function saldoPendiente(recibos: FilaRecibo[]): number {
  const porReserva = new Map<string, FilaRecibo[]>();
  for (const r of recibos) porReserva.set(r.reservaUid, [...(porReserva.get(r.reservaUid) ?? []), r]);
  let saldo = 0;
  porReserva.forEach((lista) => {
    const ultimo = lista.reduce((a, b) => (b.numero > a.numero ? b : a));
    const recibido = lista.reduce((s, r) => s + r.recibido, 0);
    saldo += Math.max(0, ultimo.total - recibido);
  });
  return saldo;
}
