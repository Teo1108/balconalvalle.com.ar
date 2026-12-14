import { describe, expect, it } from 'vitest';
import { planRecibido, planSena, reciboDesdeAirtable, saldoDeReserva, siguienteNumero } from './recibos';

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

import { reservasParaRecibo } from './recibos';
import type { FilaReserva } from './sync';

const res = (p: Partial<FilaReserva>): FilaReserva => ({
  uid: 'u', cabana: 'cabana1', origen: 'Google', huesped: 'X', checkIn: '2027-03-01', checkOut: '2027-03-03',
  noches: 2, precio: 100, estado: 'Futura', ...p,
});

describe('reservasParaRecibo', () => {
  it('incluye futuras, realizadas recientes o con saldo, y excluye canceladas', () => {
    const lista = reservasParaRecibo(
      [
        res({ uid: 'futura', checkIn: '2027-04-01', checkOut: '2027-04-03' }),
        res({ uid: 'realizada-reciente', estado: 'Realizada', checkOut: '2027-03-20' }),
        res({ uid: 'realizada-vieja-pagada', estado: 'Realizada', checkOut: '2027-01-10' }),
        res({ uid: 'realizada-vieja-con-saldo', estado: 'Realizada', checkOut: '2027-01-05' }),
        res({ uid: 'cancelada', estado: 'Cancelada', checkIn: '2027-04-01', checkOut: '2027-04-03' }),
      ],
      [
        { numero: 'REC-0001', fecha: '2027-01-10', huesped: 'X', cabana: 'cabana1', checkIn: '', checkOut: '', total: 100, recibido: 100, reservaUid: 'realizada-vieja-pagada' },
        { numero: 'REC-0002', fecha: '2027-01-05', huesped: 'X', cabana: 'cabana1', checkIn: '', checkOut: '', total: 100, recibido: 10, reservaUid: 'realizada-vieja-con-saldo' },
      ],
      '2027-03-25',
    );
    expect(lista.map((r) => r.uid)).toEqual(['realizada-vieja-con-saldo', 'realizada-reciente', 'futura']);
  });
});

describe('reservas saldadas', () => {
  it('una marcada como pagada no aparece para cobrar', () => {
    expect(reservasParaRecibo([res({ pagada: true })], [], '2027-02-01')).toEqual([]);
  });
});

import { preReservasDesdeIcs } from './recibos';

describe('preReservasDesdeIcs', () => {
  it('convierte los eventos del calendario de pre-reservas de una cabaña', () => {
    const ics = ['BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'UID:pre1@google.com', 'SUMMARY:Pre-reserva Ana',
      'DTSTART;VALUE=DATE:20270310', 'DTEND;VALUE=DATE:20270312', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    expect(preReservasDesdeIcs(ics, 'cabana2')).toEqual([
      { eventId: 'pre1@google.com', cabana: 'cabana2', checkIn: '2027-03-10', checkOut: '2027-03-12' },
    ]);
  });
});

describe('saldoDeReserva', () => {
  const rec = (reservaUid: string, recibido: number) => ({
    numero: 'REC-0001', fecha: '2027-03-01', huesped: '', cabana: 'cabana1' as const, checkIn: '', checkOut: '', total: 0, recibido, reservaUid,
  });
  it('es el total menos las señas de esa reserva', () => {
    expect(saldoDeReserva({ uid: 'a', precio: 179700 }, [rec('a', 20000), rec('b', 5000)])).toBe(159700);
  });
  it('nunca es negativo', () => {
    expect(saldoDeReserva({ uid: 'a', precio: 10000 }, [rec('a', 20000)])).toBe(0);
  });
});

describe('planSena', () => {
  const rec = (numero: string, recibido: number, id = numero) => ({
    id, numero, fecha: '2027-03-01', huesped: '', cabana: 'cabana1' as const, checkIn: '', checkOut: '', total: 0, recibido, reservaUid: 'a',
  });
  it('sin recibos crea uno nuevo', () => {
    expect(planSena('a', 30000, [])).toEqual({ crear: true });
  });
  it('con recibos corrige el primero (la seña)', () => {
    expect(planSena('a', 25000, [rec('REC-0009', 100000), rec('REC-0003', 30000)])).toEqual({ actualizarId: 'REC-0003', monto: 25000 });
  });
  it('si el monto no cambió no hace nada', () => {
    expect(planSena('a', 30000, [rec('REC-0003', 30000)])).toEqual({});
  });
  it('seña 0 sin recibos no crea nada', () => {
    expect(planSena('a', 0, [])).toEqual({});
  });
});

describe('planRecibido', () => {
  const rec = (numero: string, recibido: number, id = numero) => ({
    id, numero, fecha: '2027-03-01', huesped: '', cabana: 'cabana1' as const, checkIn: '', checkOut: '', total: 0, recibido, reservaUid: 'a',
  });
  it('si sube, crea un recibo por la diferencia', () => {
    expect(planRecibido(100000, [rec('REC-0003', 30000)])).toEqual({ crear: 70000, actualizar: [], borrar: [] });
  });
  it('sin recibos crea uno por el total', () => {
    expect(planRecibido(50000, [])).toEqual({ crear: 50000, actualizar: [], borrar: [] });
  });
  it('si baja, achica desde el último recibo', () => {
    expect(planRecibido(40000, [rec('REC-0003', 30000), rec('REC-0009', 50000)])).toEqual({
      actualizar: [{ id: 'REC-0009', monto: 10000 }],
      borrar: [],
    });
  });
  it('si baja más que el último, lo borra y sigue con el anterior', () => {
    expect(planRecibido(20000, [rec('REC-0009', 50000), rec('REC-0003', 30000)])).toEqual({
      actualizar: [{ id: 'REC-0003', monto: 20000 }],
      borrar: ['REC-0009'],
    });
  });
  it('si no cambia no hace nada', () => {
    expect(planRecibido(80000, [rec('REC-0003', 30000), rec('REC-0009', 50000)])).toEqual({ actualizar: [], borrar: [] });
  });
});
