import { describe, expect, it } from 'vitest';
import { armarReporte, type FilaRecibo } from './reporte';
import type { FilaReserva } from './sync';
import type { Tarifa } from './tarifas';

const T: Tarifa[] = [
  { temporada: 'Alta', meses: [1, 2, 7, 8], precioNoche: 99900 },
  { temporada: 'Media', meses: [12, 3, 9], precioNoche: 79900 },
  { temporada: 'Baja', meses: [4, 5, 6, 10, 11], precioNoche: 69900 },
];

const reserva = (p: Partial<FilaReserva> = {}): FilaReserva => ({
  uid: 'u1', cabana: 'cabana1', origen: 'Google', huesped: 'Pablo',
  checkIn: '2027-03-10', checkOut: '2027-03-13', noches: 3, precio: 239700, estado: 'Futura', ...p,
});
const recibo = (p: Partial<FilaRecibo> = {}): FilaRecibo => ({
  numero: 'REC-0001', fecha: '2027-03-05', huesped: 'Pablo', cabana: 'cabana1',
  checkIn: '2027-03-10', checkOut: '2027-03-13', total: 239700, recibido: 23970, reservaUid: 'u1', ...p,
});
const base = { preReservas: [], recibos: [], tarifas: T, desde: '2027-03-01', hasta: '2027-03-31', agrupacion: 'mes' as const };

describe('armarReporte', () => {
  it('con precio de Tarifas y dólares cuenta en pesos (los dólares quedan como dato)', () => {
    const r = armarReporte({ ...base, reservas: [reserva({ montoUsd: 300 })], hoy: '2027-03-11' });
    expect(r.totales).toMatchObject({ realizado: 79900, aprox: 159800, realizadoUsd: 0, aproxUsd: 0 });
  });

  it('sin ningún precio en pesos y con dólares cuenta solo en dólares, con el monto real', () => {
    const r = armarReporte({ ...base, reservas: [reserva({ montoUsd: 300, precio: 0, pagada: true })], hoy: '2027-03-11' });
    expect(r.totales).toMatchObject({ realizado: 0, aprox: 0, cobrado: 0, realizadoUsd: 100, aproxUsd: 200 });
  });

  it('dólares: pagada o Booking realizada es cobrado (al check-in); el resto queda como saldo', () => {
    const r = armarReporte({
      ...base,
      reservas: [
        reserva({ uid: 'a', montoUsd: 300, precio: 0, pagada: true }),
        reserva({ uid: 'b', montoUsd: 120, precio: 0, origen: 'Booking', estado: 'Realizada', checkIn: '2027-03-01', checkOut: '2027-03-02', noches: 1 }),
        reserva({ uid: 'c', montoUsd: 90, precio: 0, checkIn: '2027-03-20', checkOut: '2027-03-21', noches: 1 }),
      ],
      hoy: '2027-03-11',
    });
    expect(r.totales).toMatchObject({ cobradoUsd: 420, saldoPendienteUsd: 90, cobrado: 0 });
  });

  it('una reserva en dólares pagada no deja saldo pendiente en pesos por su seña', () => {
    const r = armarReporte({ ...base, reservas: [reserva({ montoUsd: 300, precio: 0, pagada: true })], recibos: [recibo()], hoy: '2027-03-20' });
    expect(r.totales.saldoPendiente).toBe(0);
  });

  it('Monto (ARS) en 0 no cuenta como cargado: manda el USD', () => {
    const r = armarReporte({ ...base, reservas: [reserva({ montoUsd: 300, montoArs: 0, precio: 0 })], hoy: '2027-03-11' });
    expect(r.totales).toMatchObject({ realizado: 0, realizadoUsd: 100, aproxUsd: 200 });
  });

  it('si además tiene pesos cargados a mano, cuenta en pesos', () => {
    const r = armarReporte({ ...base, reservas: [reserva({ montoUsd: 300, montoArs: 30000, precio: 30000 })], hoy: '2027-03-11' });
    expect(r.totales).toMatchObject({ realizado: 10000, aprox: 20000, realizadoUsd: 0, aproxUsd: 0 });
  });

  it('reparte las noches entre realizado y aprox. según hoy', () => {
    const r = armarReporte({ ...base, reservas: [reserva()], hoy: '2027-03-11' });
    expect(r.totales).toMatchObject({ realizado: 79900, aprox: 159800 });
    expect(r.barras).toEqual([{ clave: '2027-03', realizado: 79900, aprox: 159800, cobrado: 0, realizadoUsd: 0, aproxUsd: 0, cobradoUsd: 0 }]);
  });

  it('la agrupación semanal empieza el lunes', () => {
    // 2027-03-10 es miércoles → semana del lunes 2027-03-08
    const r = armarReporte({ ...base, agrupacion: 'semana', reservas: [reserva()], hoy: '2027-03-01' });
    expect(r.barras.map((b) => b.clave)).toEqual(['2027-03-08']);
  });

  it('las reservas canceladas no suman', () => {
    const r = armarReporte({ ...base, reservas: [reserva({ estado: 'Cancelada' })], hoy: '2027-03-01' });
    expect(r.totales.aprox).toBe(0);
  });

  it('una pre-reserva que ya está en el calendario no se cuenta dos veces', () => {
    const r = armarReporte({
      ...base,
      reservas: [reserva({ uid: 'ev9@google.com' })],
      preReservas: [{ eventId: 'ev9', cabana: 'cabana1', checkIn: '2027-03-10', checkOut: '2027-03-13' }],
      hoy: '2027-03-01',
    });
    expect(r.totales.aprox).toBe(239700);
  });

  it('una pre-reserva que no está en el calendario suma como aprox.', () => {
    const r = armarReporte({
      ...base,
      reservas: [],
      preReservas: [{ eventId: 'ev1', cabana: 'cabana2', checkIn: '2027-03-20', checkOut: '2027-03-22' }],
      hoy: '2027-03-01',
    });
    expect(r.totales.aprox).toBe(159800);
  });

  it('seña y resto de la misma reserva dejan saldo 0', () => {
    const r = armarReporte({
      ...base,
      reservas: [reserva()],
      recibos: [recibo(), recibo({ numero: 'REC-0002', fecha: '2027-03-10', recibido: 215730 })],
      hoy: '2027-03-01',
    });
    expect(r.totales.cobrado).toBe(239700);
    expect(r.totales.saldoPendiente).toBe(0);
  });

  it('el saldo pendiente es total menos lo recibido', () => {
    const r = armarReporte({ ...base, reservas: [reserva()], recibos: [recibo()], hoy: '2027-03-01' });
    expect(r.totales.saldoPendiente).toBe(215730);
  });

  it('filtra por cabaña', () => {
    const r = armarReporte({
      ...base,
      cabana: 'cabana2',
      reservas: [reserva(), reserva({ uid: 'u2', cabana: 'cabana2', checkIn: '2027-03-20', checkOut: '2027-03-21' })],
      recibos: [recibo()],
      hoy: '2027-03-01',
    });
    expect(r.totales).toEqual({ realizado: 0, aprox: 79900, cobrado: 0, saldoPendiente: 239700, realizadoUsd: 0, aproxUsd: 0, cobradoUsd: 0, saldoPendienteUsd: 0 });
  });

  it('solo cuenta noches dentro del rango', () => {
    const r = armarReporte({ ...base, desde: '2027-03-12', hasta: '2027-03-31', reservas: [reserva()], hoy: '2027-03-01' });
    expect(r.totales.aprox).toBe(79900);
  });
});

describe('arreglos de la revisión', () => {
  it('una pre-reserva vencida no cuenta como realizado ni suma noches pasadas', () => {
    const r = armarReporte({
      ...base,
      reservas: [],
      preReservas: [{ eventId: 'ev1', cabana: 'cabana1', checkIn: '2027-03-10', checkOut: '2027-03-13' }],
      hoy: '2027-03-12',
    });
    expect(r.totales).toMatchObject({ realizado: 0, aprox: 79900 });
  });

  it('las reservas usan el precio guardado, no la tarifa actual', () => {
    const tarifasNuevas = T.map((t) => ({ ...t, precioNoche: t.precioNoche * 2 }));
    const r = armarReporte({ ...base, tarifas: tarifasNuevas, reservas: [reserva()], hoy: '2027-04-01' });
    expect(r.totales.realizado).toBe(239700);
  });

  it('una pre-reserva en un mes sin tarifa no rompe el reporte', () => {
    const r = armarReporte({
      ...base,
      tarifas: T.slice(0, 1),
      reservas: [],
      preReservas: [{ eventId: 'ev1', cabana: 'cabana1', checkIn: '2027-03-10', checkOut: '2027-03-12' }],
      hoy: '2027-03-01',
    });
    expect(r.totales.aprox).toBe(0);
  });

  it('el saldo pendiente no incluye reservas canceladas', () => {
    const r = armarReporte({ ...base, reservas: [reserva({ estado: 'Cancelada' })], recibos: [recibo()], hoy: '2027-03-01' });
    expect(r.totales.saldoPendiente).toBe(0);
  });
});

describe('futuras en dólares con precio estimado', () => {
  it('suman en US$ con el monto real y en pesos con el estimado', () => {
    const est = reserva({ precio: 300000, precioEstimado: true, montoUsd: 200, noches: 3 });
    const r = armarReporte({ ...base, reservas: [est], hoy: '2027-03-01' });
    expect(r.totales).toMatchObject({ aprox: 300000, aproxUsd: 200, saldoPendiente: 300000, saldoPendienteUsd: 200 });
  });
});

describe('redondeo y saldo', () => {
  it('el total da lo mismo agrupando por día que por mes', () => {
    const juan = reserva({ checkIn: '2026-12-25', checkOut: '2027-01-05', noches: 11, precio: 958900 });
    const t = (agrupacion: 'dia' | 'mes') =>
      armarReporte({ ...base, agrupacion, desde: '2026-12-01', hasta: '2026-12-31', reservas: [juan], hoy: '2026-12-09' }).totales.aprox;
    expect(t('dia')).toBe(610209);
    expect(t('mes')).toBe(610209);
  });

  it('el saldo usa el precio actual de la reserva, no el total viejo del recibo', () => {
    const r = armarReporte({ ...base, reservas: [reserva({ precio: 200000 })], recibos: [recibo({ recibido: 50000 })], hoy: '2027-03-01' });
    expect(r.totales.saldoPendiente).toBe(150000);
  });

  it('el saldo respeta el período: una reserva con check-in en otro mes no suma', () => {
    const abril = reserva({ uid: 'u2', checkIn: '2027-04-10', checkOut: '2027-04-12', noches: 2, precio: 139800 });
    const dolares = reserva({ uid: 'u3', checkIn: '2027-04-20', checkOut: '2027-04-22', precio: 0, montoUsd: 150 });
    const r = armarReporte({ ...base, reservas: [reserva(), abril, dolares], hoy: '2027-03-01' });
    expect(r.totales).toMatchObject({ saldoPendiente: 239700, saldoPendienteUsd: 0 });
  });
});

describe('pre-reservas desde calendario', () => {
  it('una pre-reserva superpuesta con una reserva de la misma cabaña no se cuenta dos veces', () => {
    const r = armarReporte({
      ...base,
      reservas: [reserva()],
      preReservas: [{ eventId: 'otro-uid', cabana: 'cabana1', checkIn: '2027-03-10', checkOut: '2027-03-13' }],
      hoy: '2027-03-01',
    });
    expect(r.totales.aprox).toBe(239700);
  });

  it('una pre-reserva en otra cabaña sí suma', () => {
    const r = armarReporte({
      ...base,
      reservas: [reserva()],
      preReservas: [{ eventId: 'otro-uid', cabana: 'cabana2', checkIn: '2027-03-10', checkOut: '2027-03-11' }],
      hoy: '2027-03-01',
    });
    expect(r.totales.aprox).toBe(239700 + 79900);
  });
});

describe('reservas marcadas como pagadas', () => {
  it('cuentan como cobrado el total: la seña en su fecha y el resto en el check-in', () => {
    const r = armarReporte({ ...base, agrupacion: 'dia', reservas: [reserva({ pagada: true })], recibos: [recibo()], hoy: '2027-03-20' });
    expect(r.totales.cobrado).toBe(239700);
    expect(r.barras.find((b) => b.clave === '2027-03-05')?.cobrado).toBe(23970);
    expect(r.barras.find((b) => b.clave === '2027-03-10')?.cobrado).toBe(239700 - 23970);
  });

  it('sin seña cargada, todo el total se cobra en el check-in', () => {
    const r = armarReporte({ ...base, reservas: [reserva({ pagada: true })], hoy: '2027-03-20' });
    expect(r.totales.cobrado).toBe(239700);
  });

  it('no dejan saldo pendiente', () => {
    const r = armarReporte({ ...base, reservas: [reserva({ pagada: true })], recibos: [recibo()], hoy: '2027-03-20' });
    expect(r.totales.saldoPendiente).toBe(0);
  });

  it('si la seña ya supera el total no se suma nada más', () => {
    const r = armarReporte({ ...base, reservas: [reserva({ pagada: true, precio: 20000 })], recibos: [recibo()], hoy: '2027-03-20' });
    expect(r.totales.cobrado).toBe(23970);
  });

  it('el resto queda fuera si el check-in cae fuera del período', () => {
    const r = armarReporte({ ...base, reservas: [reserva({ pagada: true, checkIn: '2027-02-27' })], hoy: '2027-03-20' });
    expect(r.totales.cobrado).toBe(0);
  });

  it('una pagada cancelada no suma el resto', () => {
    const r = armarReporte({ ...base, reservas: [reserva({ pagada: true, estado: 'Cancelada' })], hoy: '2027-03-20' });
    expect(r.totales.cobrado).toBe(0);
  });
});
