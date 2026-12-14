// Precio real por noche anotado en las notas del calendario ("59900 x noche",
// "por noche 59900"). Cada canal cobra distinto, así que cuando la nota lo
// tiene, manda sobre la tabla Tarifas. Por ahora sale de la nota; más adelante
// puede tener su propio campo.
import type { FilaReserva } from './sync';

const NUMERO = String.raw`(\d{1,3}(?:\.\d{3})+|\d{4,})`;
// "por noche 59900": el número va después (prioridad: "20000 por noche 59900" → 59900).
const DESPUES = new RegExp(String.raw`(?:x|por)\s*noches?\s*\$?\s*${NUMERO}(?!\s*usd)`, 'i');
// "59900 x noche" / "89000$ x noche".
const ANTES = new RegExp(String.raw`${NUMERO}\s*\$?\s*(?:pesos\s*)?(?:x|por)\s*noches?`, 'i');

export function precioNocheDeNota(nota: string): number | null {
  const m = nota.match(DESPUES) ?? nota.match(ANTES);
  if (!m) return null;
  const n = Number(m[1].replace(/\./g, ''));
  return n >= 1000 ? n : null;
}

// Reservas con el total real en pesos: Monto (ARS) cargado a mano; si no, el de la
// nota (precio por noche × noches); si no, el del título del evento; si no, la tarifa.
// Solo para mostrar y calcular: la sincronización sigue guardando la tarifa.
export function conPrecioDeNota(reservas: FilaReserva[]): FilaReserva[] {
  return reservas.map((r) => {
    if (typeof r.montoArs === 'number') return { ...r, precio: r.montoArs };
    const porNoche = precioNocheDeNota(r.descripcion ?? '') ?? precioNocheDeNota(r.huesped);
    return porNoche && r.noches > 0 ? { ...r, precio: porNoche * r.noches } : r;
  });
}
