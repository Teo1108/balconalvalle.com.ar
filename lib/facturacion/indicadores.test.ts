import { describe, expect, it } from 'vitest';
import { estadiaPromedio, huecos, nochesLibres, ocupacionPorMes } from './indicadores';
import type { FilaReserva } from './sync';

const r = (checkIn: string, checkOut: string, p: Partial<FilaReserva> = {}): FilaReserva => ({
  uid: `${checkIn}-${checkOut}-${p.cabana ?? 'cabana1'}`, cabana: 'cabana1', origen: 'Google', huesped: '',
  checkIn, checkOut, noches: 0, precio: 0, estado: 'Futura', ...p,
});
const MARZO = { desde: '2027-03-01', hasta: '2027-03-31' };

describe('ocupacionPorMes', () => {
  it('calcula el % por cabaña y el total del período', () => {
    const o = ocupacionPorMes({ reservas: [r('2027-03-10', '2027-03-13')], ...MARZO });
    expect(o.meses).toEqual([{ mes: '2027-03', cabana1: 9.7, cabana2: 0, cabana3: 0 }]);
    expect(o.total).toBe(3.2); // 3 noches de 93 (tres cabañas)
  });

  it('antes de abrir, la Cabaña 3 no cuenta (null y fuera del total)', () => {
    const o = ocupacionPorMes({ reservas: [r('2026-12-10', '2026-12-13')], desde: '2026-12-01', hasta: '2026-12-31' });
    expect(o.meses).toEqual([{ mes: '2026-12', cabana1: 9.7, cabana2: 0, cabana3: null }]);
    expect(o.total).toBe(4.8);
  });

  it('en un período que cruza la apertura, la Cabaña 3 cuenta solo desde el 01/01/2027', () => {
    const o = ocupacionPorMes({
      reservas: [r('2027-01-01', '2027-01-02', { cabana: 'cabana3' })],
      desde: '2026-12-31',
      hasta: '2027-01-01',
      agrupacion: 'semana',
    });
    // 2 noches de cabaña 1 + 2 de cabaña 2 + 1 de cabaña 3 = 5 disponibles; 1 ocupada.
    expect(o.total).toBe(20);
    expect(o.meses[0].cabana3).toBe(100);
  });

  it('solo cuenta las noches dentro del rango', () => {
    const o = ocupacionPorMes({ reservas: [r('2027-03-30', '2027-04-02')], ...MARZO });
    expect(o.meses[0].cabana1).toBe(6.5); // 2/31
  });

  it('reservas superpuestas no cuentan una noche dos veces', () => {
    const o = ocupacionPorMes({ reservas: [r('2027-03-10', '2027-03-13'), r('2027-03-11', '2027-03-12')], ...MARZO });
    expect(o.meses[0].cabana1).toBe(9.7);
  });

  it('las canceladas no cuentan', () => {
    const o = ocupacionPorMes({ reservas: [r('2027-03-10', '2027-03-13', { estado: 'Cancelada' })], ...MARZO });
    expect(o.total).toBe(0);
  });

  it('con filtro de cabaña el total es solo de esa cabaña', () => {
    const o = ocupacionPorMes({ reservas: [r('2027-03-10', '2027-03-13')], ...MARZO, cabana: 'cabana1' });
    expect(o.total).toBe(9.7);
  });
});

describe('nochesLibres', () => {
  it('lista las noches sin reserva de los próximos días', () => {
    const libres = nochesLibres([r('2027-03-02', '2027-03-04')], '2027-03-01', 5);
    expect(libres.cabana1).toEqual(['2027-03-01', '2027-03-04', '2027-03-05']);
    expect(libres.cabana2).toHaveLength(5);
    expect(libres.cabana3).toHaveLength(5);
  });

  it('la Cabaña 3 no tiene noches libres antes de abrir', () => {
    const libres = nochesLibres([], '2026-12-30', 4);
    expect(libres.cabana3).toEqual(['2027-01-01', '2027-01-02']);
  });
});

describe('huecos', () => {
  it('encuentra un tramo de 1 noche entre dos reservas', () => {
    expect(huecos([r('2027-03-01', '2027-03-05'), r('2027-03-06', '2027-03-09')], '2027-03-01')).toEqual([
      { cabana: 'cabana1', desde: '2027-03-05', hasta: '2027-03-06', noches: 1 },
    ]);
  });

  it('un tramo de 4 noches no es hueco', () => {
    expect(huecos([r('2027-03-01', '2027-03-05'), r('2027-03-09', '2027-03-12')], '2027-03-01')).toEqual([]);
  });

  it('sin reserva posterior no hay hueco', () => {
    expect(huecos([r('2027-03-01', '2027-03-05')], '2027-03-01')).toEqual([]);
  });

  it('reservas pegadas no dejan hueco', () => {
    expect(huecos([r('2027-03-01', '2027-03-05'), r('2027-03-05', '2027-03-08')], '2027-03-01')).toEqual([]);
  });

  it('ignora huecos ya pasados', () => {
    expect(huecos([r('2027-03-01', '2027-03-05'), r('2027-03-06', '2027-03-09')], '2027-03-07')).toEqual([]);
  });
});

describe('estadiaPromedio', () => {
  it('promedia las noches de las reservas con check-in en el rango', () => {
    expect(estadiaPromedio([r('2027-03-01', '2027-03-03', { noches: 2 }), r('2027-03-10', '2027-03-15', { noches: 5 })], MARZO.desde, MARZO.hasta)).toBe(3.5);
  });

  it('sin reservas da 0', () => {
    expect(estadiaPromedio([], MARZO.desde, MARZO.hasta)).toBe(0);
  });
});

import { comparacionAnual } from './indicadores';

describe('comparacionAnual', () => {
  const reservas = [
    r('2026-03-10', '2026-03-12', { noches: 2, precio: 200 }),
    r('2025-03-01', '2025-03-04', { noches: 3, precio: 300, cabana: 'cabana2' }),
    r('2026-03-20', '2026-03-21', { noches: 1, precio: 100, estado: 'Cancelada' }),
  ];

  it('devuelve los 12 meses con noches y facturado de cada año', () => {
    const c = comparacionAnual(reservas, 2026);
    expect(c).toHaveLength(12);
    expect(c[2]).toEqual({ mes: '03', nochesActual: 2, nochesAnterior: 3, facturadoActual: 200, facturadoAnterior: 300, facturadoUsdActual: 0, facturadoUsdAnterior: 0 });
    expect(c[0]).toEqual({ mes: '01', nochesActual: 0, nochesAnterior: 0, facturadoActual: 0, facturadoAnterior: 0, facturadoUsdActual: 0, facturadoUsdAnterior: 0 });
  });

  it('una reserva con monto en USD y sin pesos suma en dólares, no en pesos', () => {
    const c = comparacionAnual([r('2025-01-09', '2025-01-11', { noches: 2, precio: 0, montoUsd: 136.18 })], 2026);
    expect(c[0]).toMatchObject({ nochesAnterior: 2, facturadoAnterior: 0, facturadoUsdAnterior: 136.18 });
  });

  it('filtra por cabaña', () => {
    expect(comparacionAnual(reservas, 2026, 'cabana1')[2]).toMatchObject({ nochesActual: 2, nochesAnterior: 0 });
  });

  it('una estadía que cruza de año reparte las noches', () => {
    const c = comparacionAnual([r('2025-12-30', '2026-01-02', { noches: 3, precio: 300 })], 2026);
    expect(c[0]).toMatchObject({ nochesActual: 1, facturadoActual: 100 });
    expect(c[11]).toMatchObject({ nochesAnterior: 2, facturadoAnterior: 200 });
  });
});

describe('ocupación según el filtro', () => {
  const reservas = [r('2027-03-10', '2027-03-13')]; // noches 10, 11, 12

  it('7 días filtrados: % sobre esos 7 días', () => {
    const o = ocupacionPorMes({ reservas, desde: '2027-03-08', hasta: '2027-03-14', cabana: 'cabana1' });
    expect(o.total).toBe(42.9); // 3/7
  });

  it('agrupado por día: 100% en las noches ocupadas', () => {
    const o = ocupacionPorMes({ reservas, desde: '2027-03-09', hasta: '2027-03-11', agrupacion: 'dia' });
    expect(o.meses.map((m) => [m.mes, m.cabana1])).toEqual([['2027-03-09', 0], ['2027-03-10', 100], ['2027-03-11', 100]]);
  });

  it('agrupado por semana: semanas de lunes, solo días dentro del filtro', () => {
    // 2027-03-08 es lunes. Filtro 08→16: semana 08 (7 días, 3 ocupados) y semana 15 (2 días, 0).
    const o = ocupacionPorMes({ reservas, desde: '2027-03-08', hasta: '2027-03-16', agrupacion: 'semana' });
    expect(o.meses.map((m) => [m.mes, m.cabana1])).toEqual([['2027-03-08', 42.9], ['2027-03-15', 0]]);
  });
});

describe('nochesLibres con el calendario en vivo', () => {
  it('descuenta también las noches ocupadas en vivo', () => {
    const libres = nochesLibres([], '2027-03-01', 3, { cabana1: ['2027-03-02'] });
    expect(libres.cabana1).toEqual(['2027-03-01', '2027-03-03']);
    expect(libres.cabana2).toHaveLength(3);
  });
});
