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
    expect(o.meses).toEqual([{ mes: '2027-03', cabana1: 9.7, cabana2: 0 }]);
    expect(o.total).toBe(4.8);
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
