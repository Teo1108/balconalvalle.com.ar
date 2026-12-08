// Pasar a pesos las reservas cobradas en dólares (Booking): el admin carga la
// cotización y se guarda Monto (ARS) = Monto (USD) × cotización.
import type { FilaReserva } from './sync';

// Reservas vigentes con dólares, sin pesos cargados (o en 0) y con check-in antes de hoy.
export function candidatasUsd(reservas: FilaReserva[], hoy: string): FilaReserva[] {
  return reservas
    .filter((r) => r.id && r.estado !== 'Cancelada' && (r.montoUsd ?? 0) > 0 && !((r.montoArs ?? 0) > 0) && r.checkIn < hoy)
    .sort((a, b) => a.checkIn.localeCompare(b.checkIn));
}

export const COTIZACION_MAXIMA = 100_000;

export const cotizacionValida = (c: number) => Number.isFinite(c) && c > 0 && c <= COTIZACION_MAXIMA;

// Pesos enteros.
export const pesosDeUsd = (usd: number, cotizacion: number) => Math.round(usd * cotizacion);
