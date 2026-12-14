import { describe, expect, it } from 'vitest';
import { conPrecioDeNota, precioNocheDeNota } from './precio-nota';
import type { FilaReserva } from './sync';

describe('precioNocheDeNota', () => {
  it.each([
    ['transfirio 20000 cobro 59900 x noche', 59900],
    ['tansfirio 20000 por noche 59900', 59900],
    ['Fernando Garbanati y Cristal 89000 x noche pago 100000', 89000],
    ['Yoel 89000$ x noche 4personas', 89000],
    ['100000 Elias 85000 x noche 3 personas', 85000],
    ['Claudio Venuza 2pers. 44900 x noche', 44900],
    ['Roman 70000 x noche', 70000],
    ['cobra 59.900 por noche', 59900],
    ['59900 X NOCHES', 59900],
  ])('%s → %d', (nota, esperado) => {
    expect(precioNocheDeNota(nota)).toBe(esperado);
  });

  it.each([
    ['transfirio 2000 chek in 16:30 al otro dia se retira misma hora 59900'],
    ['Pricila 60usd x noches 2personas'],
    ['pago 94900 pesos'],
    [''],
  ])('sin precio por noche: %s', (nota) => {
    expect(precioNocheDeNota(nota)).toBeNull();
  });
});

describe('conPrecioDeNota', () => {
  const r = (p: Partial<FilaReserva>): FilaReserva => ({
    uid: 'u', cabana: 'cabana2', origen: 'Google', huesped: 'Santiago', checkIn: '2026-11-06', checkOut: '2026-11-09',
    noches: 3, precio: 209700, estado: 'Realizada', ...p,
  });

  it('el total pasa a ser precio de la nota × noches', () => {
    const [x] = conPrecioDeNota([r({ descripcion: 'transfirio 20000 cobro 59900 x noche' })]);
    expect(x.precio).toBe(179700);
  });

  it('lee el precio pactado del título del evento', () => {
    expect(conPrecioDeNota([r({ huesped: 'Juan Insaurralde - cab2 94900 x noche' })])[0].precio).toBe(284700);
    expect(conPrecioDeNota([r({ huesped: 'Alex leonel - cab2 20000 99900 x noche' })])[0].precio).toBe(299700);
    expect(conPrecioDeNota([r({ huesped: 'Valeria Soto - 240 usd' })])[0].precio).toBe(209700);
  });

  it('la nota manda sobre el título', () => {
    expect(conPrecioDeNota([r({ huesped: 'Juan 94900 x noche', descripcion: '59900 x noche' })])[0].precio).toBe(179700);
  });

  it('sin precio en la nota queda la tarifa', () => {
    expect(conPrecioDeNota([r({ descripcion: 'pago 94900 pesos' }), r({})]).map((x) => x.precio)).toEqual([209700, 209700]);
  });
});

describe('Monto (ARS) cargado a mano', () => {
  const r = (p: Partial<FilaReserva>): FilaReserva => ({
    uid: 'u', cabana: 'cabana2', origen: 'Google', huesped: 'X', checkIn: '2026-11-06', checkOut: '2026-11-09',
    noches: 3, precio: 209700, estado: 'Realizada', ...p,
  });
  it('manda sobre la nota y la tarifa', () => {
    const [x] = conPrecioDeNota([r({ montoArs: 150000, descripcion: '59900 x noche' })]);
    expect(x.precio).toBe(150000);
  });

  it('solo Monto (USD) no cambia el total en pesos', () => {
    const [x] = conPrecioDeNota([r({ montoUsd: 120 })]);
    expect(x.precio).toBe(209700);
  });
});
