import { describe, expect, it } from 'vitest';
import { reciboDesdeAirtable, siguienteNumero } from './recibos';

describe('recibos', () => {
  it('el primer recibo es REC-0001', () => {
    expect(siguienteNumero([])).toBe('REC-0001');
  });

  it('sigue el número más alto', () => {
    expect(siguienteNumero(['REC-0009', 'REC-0010'])).toBe('REC-0011');
  });

  it('ignora números con otro formato', () => {
    expect(siguienteNumero(['', 'prueba', 'REC-0002'])).toBe('REC-0003');
  });

  it('convierte una fila de Airtable', () => {
    expect(
      reciboDesdeAirtable({
        id: 'rec1',
        fields: {
          'Número': 'REC-0001', Fecha: '2027-03-05', 'Huésped': 'Pablo', 'Cabaña': 'cabana1',
          'Check-in': '2027-03-10', 'Check-out': '2027-03-13', 'Total (ARS)': 239700,
          'Monto recibido (ARS)': 23970, 'Reserva UID': 'u1',
        },
      }),
    ).toEqual({
      id: 'rec1', numero: 'REC-0001', fecha: '2027-03-05', huesped: 'Pablo', cabana: 'cabana1',
      checkIn: '2027-03-10', checkOut: '2027-03-13', total: 239700, recibido: 23970, reservaUid: 'u1',
    });
  });
});
