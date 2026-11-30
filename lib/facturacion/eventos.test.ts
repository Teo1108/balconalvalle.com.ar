import { describe, expect, it } from 'vitest';
import { parseIcsEvents, parseIcsRanges } from '@/lib/disponibilidad';
import { deduplicar, type EventoCabana } from './eventos';

const ICS = [
  'BEGIN:VCALENDAR',
  'BEGIN:VEVENT',
  'UID:abc123@google.com',
  'SUMMARY:Reserva cabania1 - Pablo',
  'DTSTART;VALUE=DATE:20270310',
  'DTEND;VALUE=DATE:20270312',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'UID:cancelado@google.com',
  'SUMMARY:Se cayó',
  'STATUS:CANCELLED',
  'DTSTART;VALUE=DATE:20270401',
  'DTEND;VALUE=DATE:20270403',
  'END:VEVENT',
  'END:VCALENDAR',
].join('\r\n');

const ev = (cabana: 'cabana1' | 'cabana2', origen: 'Google' | 'Booking', start: string, end: string): EventoCabana => ({
  uid: `${origen}-${cabana}-${start}`,
  summary: origen === 'Google' ? 'Reserva' : 'CLOSED - Not available',
  start,
  end,
  cabana,
  origen,
});

describe('parseIcsEvents', () => {
  it('devuelve UID, resumen y fechas, sin los cancelados', () => {
    expect(parseIcsEvents(ICS)).toEqual([
      { uid: 'abc123@google.com', summary: 'Reserva cabania1 - Pablo', start: '2027-03-10', end: '2027-03-12' },
    ]);
  });

  it('parseIcsRanges da los mismos rangos que antes', () => {
    expect(parseIcsRanges(ICS)).toEqual([{ start: '2027-03-10', end: '2027-03-12' }]);
  });
});

describe('deduplicar', () => {
  it('Google y Booking superpuestos en la misma cabaña cuentan una vez (gana Google)', () => {
    const r = deduplicar([ev('cabana1', 'Google', '2027-03-10', '2027-03-12'), ev('cabana1', 'Booking', '2027-03-10', '2027-03-12')]);
    expect(r).toHaveLength(1);
    expect(r[0].origen).toBe('Google');
  });

  it('el mismo par en cabañas distintas se mantiene', () => {
    expect(deduplicar([ev('cabana1', 'Google', '2027-03-10', '2027-03-12'), ev('cabana2', 'Booking', '2027-03-10', '2027-03-12')])).toHaveLength(2);
  });

  it('fechas pegadas (check-out = check-in) no se superponen', () => {
    expect(deduplicar([ev('cabana1', 'Google', '2027-03-10', '2027-03-12'), ev('cabana1', 'Booking', '2027-03-12', '2027-03-14')])).toHaveLength(2);
  });
});

describe('fecha de creación y Despegar', () => {
  it('lee CREATED como fecha de creación (hora de Argentina)', () => {
    const ics = ['BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'UID:x@google.com', 'SUMMARY:Ana', 'CREATED:20270201T020000Z',
      'DTSTART;VALUE=DATE:20270310', 'DTEND;VALUE=DATE:20270312', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    expect(parseIcsEvents(ics)[0].creado).toBe('2027-01-31');
  });

  it('prioridad Google > Booking > Despegar cuando se superponen en la misma cabaña', () => {
    const r = deduplicar([
      ev('cabana1', 'Booking', '2027-03-10', '2027-03-12'),
      { ...ev('cabana1', 'Booking', '2027-03-10', '2027-03-12'), origen: 'Despegar' as const, uid: 'desp' },
      { ...ev('cabana1', 'Booking', '2027-03-20', '2027-03-22'), origen: 'Despegar' as const, uid: 'desp2' },
    ]);
    expect(r.map((e) => e.origen)).toEqual(['Booking', 'Despegar']);
    expect(r[1].uid).toBe('desp2');
  });
});

describe('descripción del evento', () => {
  it('lee DESCRIPTION con saltos de línea y caracteres escapados', () => {
    const ics = ['BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'UID:x@google.com', 'SUMMARY:Ana',
      'DESCRIPTION:Pagó seña $20.000\\, por transferencia\\nSaldo al llegar',
      'DTSTART;VALUE=DATE:20270310', 'DTEND;VALUE=DATE:20270312', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    expect(parseIcsEvents(ics)[0].descripcion).toBe('Pagó seña $20.000, por transferencia\nSaldo al llegar');
  });
});
