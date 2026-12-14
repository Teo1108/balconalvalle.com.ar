import { describe, expect, it } from 'vitest';
import { candidatasUsd, cotizacionValida, pesosDeUsd } from './convertir-usd';
import type { FilaReserva } from './sync';

const r = (p: Partial<FilaReserva>): FilaReserva => ({
  id: 'rec1', uid: 'u', cabana: 'cabana1', origen: 'Booking', huesped: 'Ana', checkIn: '2026-11-01', checkOut: '2026-11-03',
  noches: 2, precio: 0, estado: 'Realizada', montoUsd: 100, ...p,
});

describe('candidatasUsd', () => {
  it('toma las de dólares sin pesos (o en 0) con check-in antes de hoy, ordenadas por fecha', () => {
    const lista = candidatasUsd(
      [
        r({ id: 'b', checkIn: '2026-11-05' }),
        r({ id: 'a', checkIn: '2026-10-01', montoArs: 0 }),
        r({ id: 'c', montoArs: 50000 }), // ya tiene pesos
        r({ id: 'd', montoUsd: undefined }), // sin dólares
        r({ id: 'e', estado: 'Cancelada' }),
        r({ id: 'f', checkIn: '2026-12-08' }), // hoy: no
      ],
      '2026-12-08',
    );
    expect(lista.map((x) => x.id)).toEqual(['a', 'b']);
  });
});

describe('pesosDeUsd y cotizacionValida', () => {
  it('multiplica y redondea a pesos', () => expect(pesosDeUsd(39.15, 1180)).toBe(46197));
  it('valida la cotización', () => {
    expect(cotizacionValida(1200)).toBe(true);
    expect(cotizacionValida(0)).toBe(false);
    expect(cotizacionValida(Number.NaN)).toBe(false);
    expect(cotizacionValida(1_000_000)).toBe(false);
  });
});

import { conUsdEstimado } from './convertir-usd';

describe('conUsdEstimado', () => {
  const b = (p: Partial<FilaReserva>): FilaReserva => ({
    uid: 'b', cabana: 'cabana1', origen: 'Booking', huesped: '', checkIn: '2026-12-30', checkOut: '2027-01-04',
    noches: 5, precio: 0, estado: 'Futura', montoUsd: 296.8, montoArs: 0, ...p,
  });
  it('una futura en dólares toma un valor estimado en pesos', () => {
    expect(conUsdEstimado([b({})], '2026-12-09', 1500)[0]).toMatchObject({ precio: 445200, precioEstimado: true });
  });
  it('no toca las pasadas, las que tienen pesos, ni nada si no hay cotización', () => {
    expect(conUsdEstimado([b({ checkIn: '2026-12-01' })], '2026-12-09', 1500)[0].precio).toBe(0);
    expect(conUsdEstimado([b({ precio: 1000 })], '2026-12-09', 1500)[0].precio).toBe(1000);
    expect(conUsdEstimado([b({})], '2026-12-09', null)[0].precio).toBe(0);
  });
});
