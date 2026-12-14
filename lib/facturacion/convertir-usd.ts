// Pasar a pesos las reservas cobradas en dólares (Booking): el admin carga la
// cotización y se guarda Monto (ARS) = Monto (USD) × cotización.
import { enDolares } from './reporte';
import type { FilaReserva } from './sync';

// Reservas vigentes con dólares, sin pesos cargados (o en 0) y con check-in antes de hoy.
export function candidatasUsd(reservas: FilaReserva[], hoy: string): FilaReserva[] {
  return reservas
    .filter((r) => r.id && r.estado !== 'Cancelada' && (r.montoUsd ?? 0) > 0 && !((r.montoArs ?? 0) > 0) && r.checkIn < hoy)
    .sort((a, b) => a.checkIn.localeCompare(b.checkIn));
}

// Reservas futuras solo en dólares: valor estimado en pesos con el dólar de hoy,
// para que no queden en $0. Solo para mostrar: no se guarda (al pasar el check-in
// se convierten de verdad en Pasar USD a pesos). Sin cotización quedan en dólares.
export function conUsdEstimado(reservas: FilaReserva[], hoy: string, cotizacion: number | null): FilaReserva[] {
  if (!cotizacion) return reservas;
  return reservas.map((r) =>
    enDolares(r) && r.estado === 'Futura' && r.checkIn >= hoy
      ? { ...r, precio: pesosDeUsd(r.montoUsd!, cotizacion), precioEstimado: true }
      : r,
  );
}

export const COTIZACION_MAXIMA = 100_000;

export const cotizacionValida = (c: number) => Number.isFinite(c) && c > 0 && c <= COTIZACION_MAXIMA;

// Pesos enteros.
export const pesosDeUsd = (usd: number, cotizacion: number) => Math.round(usd * cotizacion);
