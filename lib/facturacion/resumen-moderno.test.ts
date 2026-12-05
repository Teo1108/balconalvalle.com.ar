import { describe, expect, it } from 'vitest';
import { resumenDelMes, type DatosResumen } from './resumen';
import { calorAnual, datosModernos } from './resumen-moderno';
import type { FilaReserva } from './sync';

const T = [{ temporada: 'Media', meses: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], precioNoche: 80000 }];
const r = (p: Partial<FilaReserva>): FilaReserva => ({
  uid: p.uid ?? 'u', cabana: 'cabana1', origen: 'Google', huesped: 'Pablo', checkIn: '2027-03-10', checkOut: '2027-03-13',
  noches: 3, precio: 240000, estado: 'Futura', ...p,
});
const base = (p: Partial<DatosResumen> = {}): DatosResumen => ({
  hoy: '2027-03-11', tarifas: T, reservas: [], preReservas: [], recibos: [], registroPreReservas: [], gastos: [], ...p,
});

describe('calorAnual', () => {
  it('cuenta las noches por mes y día de la semana, sin la noche de salida', () => {
    // 10/03/2027 es miércoles: noches mié, jue y vie.
    const c = calorAnual([r({}), r({ uid: 'b', cabana: 'cabana2', checkIn: '2027-03-12', checkOut: '2027-03-13', noches: 1 })], 2027);
    expect(c[2]).toEqual([0, 0, 1, 1, 2, 0, 0]);
    expect(c.flat().reduce((a, b) => a + b, 0)).toBe(4);
  });

  it('ignora las canceladas y otros años', () => {
    const c = calorAnual([r({ estado: 'Cancelada' }), r({ uid: 'x', checkIn: '2026-03-10', checkOut: '2026-03-12' })], 2027);
    expect(c.flat().every((n) => n === 0)).toBe(true);
  });
});

describe('datosModernos', () => {
  const d = base({
    reservas: [
      r({}),
      r({ uid: 'ene', checkIn: '2027-01-05', checkOut: '2027-01-07', noches: 2, precio: 160000, estado: 'Realizada', origen: 'Booking' }),
      r({ uid: 'dic', checkIn: '2026-12-20', checkOut: '2026-12-21', noches: 1, precio: 80000, estado: 'Realizada' }),
    ],
  });
  const m = datosModernos(d, resumenDelMes(d));

  it('el mes del año coincide con el total del resumen', () => {
    expect(m.facturado[2]).toBe(resumenDelMes(d).totalMes);
    expect(m.facturado[0]).toBe(160000);
    expect(m.facturadoAnterior[11]).toBe(80000);
  });

  it('marca como futuros los meses después del actual', () => {
    expect(m.futuroDesde).toBe(3);
    expect(m.futuroDesdeAnterior).toBe(12);
    const proximo = datosModernos(d, resumenDelMes(d, `${m.anio + 1}-01`));
    expect(proximo.futuroDesde).toBe(0);
    expect(proximo.futuroDesdeAnterior).toBe(3);
  });

  it('los últimos 3 meses cruzan al año anterior', () => {
    const e = datosModernos(d, resumenDelMes(d, '2027-01'));
    expect(e.ultimos3).toEqual([0, 80000, 160000]);
  });

  it('el origen del mes solo trae canales con noches', () => {
    expect(m.origen.map((o) => o.noches).every((n) => n > 0)).toBe(true);
    expect(m.origen.reduce((s, o) => s + o.noches, 0)).toBe(3);
  });
});
