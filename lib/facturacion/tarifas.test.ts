import { describe, expect, it } from 'vitest';
import { noches, precioEstadia, precioNoche, tarifaDesdeAirtable, type Tarifa } from './tarifas';

const T: Tarifa[] = [
  { temporada: 'Alta', meses: [1, 2, 7, 8], precioNoche: 99900 },
  { temporada: 'Media', meses: [12, 3, 9], precioNoche: 79900 },
  { temporada: 'Baja', meses: [4, 5, 6, 10, 11], precioNoche: 69900 },
];

describe('tarifas', () => {
  it('2 noches en marzo = 159.800', () => {
    expect(precioEstadia('2027-03-10', '2027-03-12', T)).toEqual({ noches: 2, total: 159800 });
  });

  it('una estadía que cruza de mes usa el precio del mes de check-in', () => {
    expect(precioEstadia('2027-07-28', '2027-08-03', T)).toEqual({ noches: 6, total: 599400 });
  });

  it('noviembre es temporada baja', () => {
    expect(precioNoche('2027-11-01', T)).toBe(69900);
  });

  it('un mes sin tarifa lanza error con el mes', () => {
    expect(() => precioNoche('2027-04-01', T.slice(0, 2))).toThrow(/4/);
  });

  it('cuenta noches entre fechas', () => {
    expect(noches('2027-12-30', '2028-01-02')).toBe(3);
  });

  it('convierte una fila de Airtable', () => {
    expect(
      tarifaDesdeAirtable({ Temporada: 'Alta', Meses: ['Enero', 'Julio'], 'Precio por noche (ARS)': 99900 }),
    ).toEqual({ temporada: 'Alta', meses: [1, 7], precioNoche: 99900 });
  });
});
