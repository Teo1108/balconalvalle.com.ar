// Cambio de fechas de una reserva desde /admin: recalcula noches, precio aproximado y estado.
import type { EstadoReserva, FilaReserva } from './sync';
import { noches, precioEstadia, type Tarifa } from './tarifas';

function fechaValida(f: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f)) return false;
  const d = new Date(`${f}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === f;
}

export const fechasValidas = (checkIn: string, checkOut: string) =>
  fechaValida(checkIn) && fechaValida(checkOut) && checkIn < checkOut;

export function cambioDeFechas(
  r: FilaReserva,
  checkIn: string,
  checkOut: string,
  hoy: string,
  tarifas: Tarifa[],
): { checkIn: string; checkOut: string; noches: number; precio: number; estado: EstadoReserva } {
  const n = noches(checkIn, checkOut);
  let precio: number;
  if (r.estado === 'Realizada' && r.precio > 0 && r.noches > 0) {
    // Estadía vieja: se mantiene el precio por noche con que se guardó, no el de hoy.
    precio = Math.round((r.precio / r.noches) * n);
  } else {
    try {
      precio = precioEstadia(checkIn, checkOut, tarifas, r.cabana).total;
    } catch {
      precio = 0; // mes sin tarifa: igual que en la sincronización
    }
  }
  const estado = r.estado === 'Cancelada' ? 'Cancelada' : checkOut <= hoy ? 'Realizada' : 'Futura';
  return { checkIn, checkOut, noches: n, precio, estado };
}
