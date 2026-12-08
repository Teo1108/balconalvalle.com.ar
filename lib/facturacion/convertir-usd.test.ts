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
