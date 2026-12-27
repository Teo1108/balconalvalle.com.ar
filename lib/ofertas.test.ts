import { describe, expect, it } from 'vitest';
import { estadoOferta, fechasOferta, mensajeOferta, nochesOferta, ofertaDeLaNoche, precioNocheOferta, precioOferta, sePisan, validarOferta, type Oferta } from './ofertas';

const oferta: Oferta = {
  cabana: 'Cabaña 1',
  desde: '2027-01-12',
  hasta: '2027-01-14',
  precioNormal: 199800,
  descuento: 15,
  codigo: 'DESCUENTOBALCON',
};

describe('días relámpago', () => {
  it('calcula noches y precio con descuento', () => {
    expect(nochesOferta(oferta)).toBe(2);
    expect(precioOferta(oferta)).toBe(169830);
  });

  it('escribe las fechas, también si cruzan de mes', () => {
    expect(fechasOferta(oferta)).toBe('12 al 14 de enero');
    expect(fechasOferta({ ...oferta, desde: '2027-01-30', hasta: '2027-02-02' })).toBe('30 de enero al 2 de febrero');
  });

  it('el mensaje de WhatsApp lleva cabaña, fechas, precio y código', () => {
    expect(mensajeOferta(oferta)).toBe(
      'Hola, quiero la oferta relámpago de la Cabaña 1 del 12 al 14 de enero por $169.830. Mi código es DESCUENTOBALCON.',
    );
  });
});

describe('carga desde el admin', () => {
  const datos = { cabana: 'cabana1', desde: '2027-01-12', hasta: '2027-01-14', descuento: '15', codigo: ' descuentobalcon ' };
  const validar = (cambios: object = {}) => validarOferta({ ...datos, ...cambios }, '2026-12-26', ['cabana1', 'cabana2']);

  it('acepta datos correctos y pasa el código a mayúsculas', () => {
    expect(validar()).toEqual({
      oferta: { cabana: 'cabana1', desde: '2027-01-12', hasta: '2027-01-14', descuento: 15, codigo: 'DESCUENTOBALCON' },
    });
  });

  it.each([
    ['cabaña que no está en la web', { cabana: 'cabana3' }],
    ['fecha que no existe', { desde: '2027-02-31', hasta: '2027-03-05' }],
    ['fecha vacía', { hasta: '' }],
    ['llegada pasada', { desde: '2026-12-25' }],
    ['salida igual a la llegada', { hasta: '2027-01-12' }],
    ['demasiadas noches', { hasta: '2027-03-01' }],
    ['descuento vacío', { descuento: '' }],
    ['descuento con decimales', { descuento: '12.5' }],
    ['descuento 100', { descuento: '100' }],
    ['código vacío', { codigo: '' }],
    ['código con espacios', { codigo: 'DESCUENTO BALCON' }],
  ])('rechaza %s', (_, cambios) => {
    expect(validar(cambios)).toHaveProperty('error');
  });

  it('detecta ofertas pisadas solo en la misma cabaña', () => {
    const a = { cabana: 'cabana1', desde: '2027-01-12', hasta: '2027-01-14', descuento: 15, codigo: 'BALCON' };
    expect(sePisan(a, { ...a, desde: '2027-01-13', hasta: '2027-01-15' })).toBe(true);
    expect(sePisan(a, { ...a, desde: '2027-01-14', hasta: '2027-01-16' })).toBe(false);
    expect(sePisan(a, { ...a, cabana: 'cabana2' })).toBe(false);
  });

  it('estado de una oferta', () => {
    expect(estadoOferta(oferta, '2027-01-12', [])).toBe('visible');
    expect(estadoOferta(oferta, '2027-01-13', [])).toBe('pasada');
    expect(estadoOferta(oferta, '2027-01-01', ['2027-01-13'])).toBe('ocupada');
    expect(estadoOferta(oferta, '2027-01-01', null)).toBe('sin-calendario');
  });
});

describe('ofertas en el calendario público', () => {
  const o = { cabana: 'Cabaña 1', desde: '2027-01-12', hasta: '2027-01-14', precioNormal: 200000, descuento: 20, codigo: 'RAYO' };
  it('marca cada noche de la oferta, no el día de salida ni otra cabaña', () => {
    const en = (cabana: string, noche: string) => ofertaDeLaNoche([o], cabana, noche) === o;
    expect(['2027-01-11', '2027-01-12', '2027-01-13', '2027-01-14'].map((n) => en('Cabaña 1', n))).toEqual([false, true, true, false]);
    expect(en('Cabaña 2', '2027-01-12')).toBe(false);
  });
  it('muestra el precio por noche con descuento', () => {
    expect(precioNocheOferta(o)).toBe(80000);
  });
});
