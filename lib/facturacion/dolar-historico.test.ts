import { describe, expect, it } from 'vitest';
import { cotizacionDelDia, indicePorFecha } from './dolar-historico';

const serie = [
  { fecha: '2026-11-27', compra: 1590, venta: 1640 },
  { fecha: '2026-11-30', compra: 1595, venta: 1645 },
  { fecha: '2026-11-30', compra: 1600, venta: 1650 }, // dos datos el mismo día: el más alto
  { fecha: '2026-10-01', compra: 1500, venta: 0 }, // sin venta: usa compra
];

describe('dólar histórico', () => {
  const idx = indicePorFecha(serie);

  it('usa la venta más alta del día del check-in', () => {
    expect(cotizacionDelDia(idx, '2026-11-30')).toEqual({ fecha: '2026-11-30', valor: 1650 });
  });

  it('si ese día no hay dato, toma el día hábil anterior', () => {
    expect(cotizacionDelDia(idx, '2026-11-29')).toEqual({ fecha: '2026-11-27', valor: 1640 });
  });

  it('no inventa: sin datos cercanos devuelve null', () => {
    expect(cotizacionDelDia(idx, '2026-10-20')).toBeNull();
    expect(cotizacionDelDia(idx, 'basura')).toBeNull();
  });

  it('valor más alto entre compra y venta', () => {
    expect(cotizacionDelDia(idx, '2026-10-01')).toEqual({ fecha: '2026-10-01', valor: 1500 });
  });
});
