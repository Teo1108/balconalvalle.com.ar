// Reporte de facturación por día, semana o mes. Todo se calcula acá, con
// código: realizado (noches pasadas), aprox. (noches futuras y pre-reservas)
// y cobrado (recibos).
import type { CabinId } from '@/lib/disponibilidad';
import { saldoPendiente } from './recibos';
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
// Para pasarlas a pesos: Herramientas → Pasar USD a pesos.
export const enDolares = (r: FilaReserva) => (r.montoUsd ?? 0) > 0 && !((r.montoArs ?? 0) > 0) && !(r.precio > 0);

// Suma en las tarjetas US$: las de dólares, también las futuras con precio en pesos
// estimado con el dólar de hoy (esas suman en los dos grupos: US$ real y pesos estimado).
export const cuentaEnUsd = (r: FilaReserva) => enDolares(r) || (r.precioEstimado === true && (r.montoUsd ?? 0) > 0);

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
function precioSeguro(checkIn: string, tarifas: Tarifa[], cabana: CabinId): number {
  try {
    return precioNoche(checkIn, tarifas, cabana);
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
  // Dólares: en las tarjetas US$ con el monto real. Pesos: el precio en pesos (cargado,
  // de Tarifas o estimado con el dólar de hoy). Una futura estimada suma en los dos.
  for (const r of reservas) {
    const usd = cuentaEnUsd(r) && r.noches > 0 ? r.montoUsd! / r.noches : 0;
    const ars = !enDolares(r) && r.noches > 0 ? r.precio / r.noches : 0;
    for (const noche of nochesDe(r.checkIn, r.checkOut)) {
      if (!enRango(noche)) continue;
      const b = balde(noche);
      const pasada = noche < p.hoy;
      if (usd) b[pasada ? 'realizadoUsd' : 'aproxUsd'] += usd;
      if (ars) b[pasada ? 'realizado' : 'aprox'] += ars;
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
      if (enRango(noche) && noche >= p.hoy) balde(noche).aprox += precioSeguro(noche, p.tarifas, pre.cabana);
    }
  }

  const recibos = p.recibos.filter(deLaCabana);
  for (const rec of recibos) if (enRango(rec.fecha)) balde(rec.fecha).cobrado += rec.recibido;

  // Reserva marcada como pagada: lo que falta para el total (precio guardado
  // menos la seña de los recibos) se cuenta cobrado el día del check-in.
  for (const r of reservas.filter((x) => x.pagada)) {
    if (enDolares(r)) continue; // su total va en Cobrado US$
    const sena = p.recibos.filter((x) => x.reservaUid === r.uid).reduce((s, x) => s + x.recibido, 0);
    const resto = r.precio - sena;
    if (resto > 0 && enRango(r.checkIn)) balde(r.checkIn).cobrado += resto;
  }

  // Dólares cobrados: el total de la reserva, el día del check-in. El resto queda como saldo
  // del período (reservas con check-in dentro del filtro).
  let saldoPendienteUsd = 0;
  for (const r of reservas.filter(cuentaEnUsd)) {
    if (!usdCobrado(r)) {
      if (enRango(r.checkIn)) saldoPendienteUsd += r.montoUsd!;
    }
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
  // Se redondea recién al final: sumar barras ya redondeadas cambia el total según la agrupación.
  const exactas = Array.from(baldes.values());
  const sumar = (k: Exclude<keyof Barra, 'clave'>) => {
    const total = exactas.reduce((s, b) => s + b[k], 0);
    return k.endsWith('Usd') ? centavos(total) : Math.round(total);
  };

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
      // Reservas con check-in dentro del período. Las de dólares van en saldoPendienteUsd;
      // las pagadas y canceladas no dejan saldo.
      saldoPendiente: saldoPendiente(reservas.filter((r) => !enDolares(r) && enRango(r.checkIn)), p.recibos, p.hoy),
    },
  };
}
