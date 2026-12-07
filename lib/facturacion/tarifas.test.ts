import { describe, expect, it } from 'vitest';
import {
  camposTarifa,
  desglosePrecio,
  noches,
  precioEstadia,
  precioNoche,
  tarifaDesdeAirtable,
  tarifasDelFormulario,
  textoTarifas,
  type Tarifa,
} from './tarifas';

const T: Tarifa[] = [
  { temporada: 'Alta', meses: [1, 2, 7, 8], precioNoche: 99900 },
  { temporada: 'Media', meses: [12, 3, 9], precioNoche: 79900 },
  { temporada: 'Baja', meses: [4, 5, 6, 10, 11], precioNoche: 69900 },
];

describe('tarifas', () => {
  it('2 noches en marzo = 159.800', () => {
    expect(precioEstadia('2027-03-10', '2027-03-12', T)).toEqual({ noches: 2, total: 159800 });
  });

  it('una estadía que cruza de mes cobra cada noche con el precio de su mes', () => {
    // 29/12 al 10/01: 3 noches de diciembre (79.900) + 9 de enero (99.900)
    expect(precioEstadia('2026-12-29', '2027-01-10', T)).toEqual({ noches: 12, total: 3 * 79900 + 9 * 99900 });
  });

  it('noviembre es temporada baja', () => {
    expect(precioNoche('2027-11-01', T)).toBe(69900);
  });

  it('un mes sin tarifa lanza error con el mes', () => {
    expect(() => precioNoche('2027-04-01', T.slice(0, 2))).toThrow(/4/);
  });

  it('desglosa por mes y arma el texto para Ellie', () => {
    const d = desglosePrecio('2027-02-27', '2027-03-03', T);
    expect(d.total).toBe(2 * 99900 + 2 * 79900);
    expect(d.tramos).toEqual([
      { mes: 'febrero', noches: 2, precioNoche: 99900, subtotal: 199800 },
      { mes: 'marzo', noches: 2, precioNoche: 79900, subtotal: 159800 },
    ]);
    expect(d.texto).toBe('4 noches: febrero 2 × $99.900 = $199.800; marzo 2 × $79.900 = $159.800. Total $359.600.');
  });

  const form = (valores: Record<string, string>) => {
    const base: Record<string, string> = { 'precio-Alta': '99.900', 'precio-Media': '79900', 'precio-Baja': '69900' };
    for (let m = 1; m <= 12; m++) base[`mes-${m}`] = T.find((t) => t.meses.includes(m))!.temporada;
    const todo = { ...base, ...valores };
    return { get: (k: string) => todo[k] ?? null };
  };

  it('lee el formulario de precios (acepta puntos de miles)', () => {
    const t = tarifasDelFormulario(form({}))!;
    expect(t.map((x) => x.temporada)).toEqual(['Alta', 'Media', 'Baja']);
    expect(t[0]).toEqual({ temporada: 'Alta', meses: [1, 2, 7, 8], precioNoche: 99900 });
    expect(t[1].meses).toEqual([3, 9, 12]);
  });

  it('mover un mes de temporada', () => {
    const t = tarifasDelFormulario(form({ 'mes-12': 'Alta' }))!;
    expect(t[0].meses).toEqual([1, 2, 7, 8, 12]);
    expect(t[1].meses).toEqual([3, 9]);
  });

  it('rechaza precio vacío, cero o negativo y temporada desconocida', () => {
    expect(tarifasDelFormulario(form({ 'precio-Baja': '' }))).toBeNull();
    expect(tarifasDelFormulario(form({ 'precio-Baja': '0' }))).toBeNull();
    expect(tarifasDelFormulario(form({ 'precio-Baja': '-5' }))).toBeNull();
    expect(tarifasDelFormulario(form({ 'mes-5': 'Otra' }))).toBeNull();
  });

  it('arma la lista de precios para Ellie', () => {
    expect(textoTarifas(T)).toBe(
      'Alta $99.900 por noche: enero, febrero, julio, agosto. Media $79.900 por noche: marzo, septiembre, diciembre. Baja $69.900 por noche: abril, mayo, junio, octubre, noviembre.',
    );
  });

  it('arma los campos de Airtable', () => {
    expect(camposTarifa(T[0])).toEqual({
      Temporada: 'Alta',
      Meses: ['Enero', 'Febrero', 'Julio', 'Agosto'],
      'Precio por noche (ARS)': 99900,
    });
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
