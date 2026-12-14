import { describe, expect, it } from 'vitest';
import { planificarSync, type FilaReserva } from './sync';
import type { EventoCabana } from './eventos';
import type { Tarifa } from './tarifas';

const T: Tarifa[] = [
  { temporada: 'Alta', meses: [1, 2, 7, 8], precioNoche: 99900 },
  { temporada: 'Media', meses: [12, 3, 9], precioNoche: 79900 },
  { temporada: 'Baja', meses: [4, 5, 6, 10, 11], precioNoche: 69900 },
];
const HOY = '2027-03-01';

const evento = (p: Partial<EventoCabana> = {}): EventoCabana => ({
  uid: 'u1', summary: 'Reserva - Pablo', start: '2027-03-10', end: '2027-03-12', cabana: 'cabana1', origen: 'Google', ...p,
});
const fila = (p: Partial<FilaReserva> = {}): FilaReserva => ({
  id: 'rec1', uid: 'u1', cabana: 'cabana1', origen: 'Google', huesped: 'Reserva - Pablo',
  checkIn: '2027-03-10', checkOut: '2027-03-12', noches: 2, precio: 159800, estado: 'Futura', ...p,
});

describe('planificarSync', () => {
  it('crea una reserva nueva como Futura con precio', () => {
    const r = planificarSync([], [evento()], HOY, T, []);
    expect(r.crear).toEqual([
      { uid: 'u1', cabana: 'cabana1', origen: 'Google', huesped: 'Reserva - Pablo', checkIn: '2027-03-10', checkOut: '2027-03-12', noches: 2, precio: 159800, estado: 'Futura' },
    ]);
    expect(r.actualizar).toEqual([]);
  });

  it('Booking se carga sin nombre de huésped', () => {
    const r = planificarSync([], [evento({ origen: 'Booking', summary: 'CLOSED - Not available' })], HOY, T, []);
    expect(r.crear[0].huesped).toBe('');
  });

  it('ignora bloqueos de Booking de más de 30 noches (calendario cerrado, no reserva)', () => {
    const r = planificarSync([], [evento({ origen: 'Booking', start: '2027-12-01', end: '2028-05-30' })], HOY, T, []);
    expect(r.crear).toEqual([]);
  });

  it('una reserva de Google larga sí se carga', () => {
    const r = planificarSync([], [evento({ start: '2027-12-01', end: '2028-01-15' })], HOY, T, []);
    expect(r.crear).toHaveLength(1);
  });

  it('ignora eventos que ya terminaron', () => {
    expect(planificarSync([], [evento({ start: '2027-02-20', end: '2027-02-22' })], HOY, T, []).crear).toEqual([]);
  });

  it('recalcula el precio si cambian las fechas', () => {
    const r = planificarSync([fila()], [evento({ end: '2027-03-13' })], HOY, T, []);
    expect(r.actualizar).toEqual([fila({ checkOut: '2027-03-13', noches: 3, precio: 239700 })]);
  });

  it('no actualiza si nada cambió', () => {
    expect(planificarSync([fila()], [evento()], HOY, T, [])).toEqual({ crear: [], actualizar: [] });
  });

  it('marca Realizada una Futura cuyo check-out ya pasó', () => {
    const r = planificarSync([fila({ checkIn: '2027-02-20', checkOut: '2027-02-22' })], [], HOY, T, []);
    expect(r.actualizar.map((f) => f.estado)).toEqual(['Realizada']);
  });

  it('marca Cancelada una Futura que desapareció del calendario', () => {
    const r = planificarSync([fila()], [], HOY, T, []);
    expect(r.actualizar.map((f) => f.estado)).toEqual(['Cancelada']);
  });

  it('no cancela nada de una cabaña cuyo calendario falló', () => {
    expect(planificarSync([fila()], [], HOY, T, ['cabana1']).actualizar).toEqual([]);
  });

  it('no toca filas Realizada ni Cancelada', () => {
    const r = planificarSync([fila({ estado: 'Realizada' }), fila({ id: 'rec2', uid: 'u2', estado: 'Cancelada' })], [], HOY, T, []);
    expect(r.actualizar).toEqual([]);
  });
});

describe('mes sin tarifa', () => {
  it('no rompe la sincronización: carga la reserva con precio 0', () => {
    const r = planificarSync([], [evento()], HOY, T.slice(0, 1), []);
    expect(r.crear).toHaveLength(1);
    expect(r.crear[0].precio).toBe(0);
  });
});

describe('modo historial', () => {
  const PASADO = { start: '2027-02-10', end: '2027-02-12' };

  it('carga eventos pasados como Realizada con precio', () => {
    const r = planificarSync([], [evento(PASADO)], HOY, T, [], { historial: true });
    expect(r.crear).toEqual([
      expect.objectContaining({ checkIn: '2027-02-10', checkOut: '2027-02-12', noches: 2, precio: 199800, estado: 'Realizada' }),
    ]);
  });

  it('una Futura que ya pasó y sigue en el calendario queda Realizada, sin duplicar', () => {
    const r = planificarSync([fila({ checkIn: '2027-02-10', checkOut: '2027-02-12', noches: 2, precio: 199800 })], [evento(PASADO)], HOY, T, [], { historial: true });
    expect(r.crear).toEqual([]);
    expect(r.actualizar.map((f) => f.estado)).toEqual(['Realizada']);
  });

  it('sigue ignorando bloqueos largos de Booking', () => {
    const r = planificarSync([], [evento({ origen: 'Booking', start: '2026-01-01', end: '2026-06-01' })], HOY, T, [], { historial: true });
    expect(r.crear).toEqual([]);
  });

  it('sin la opción, los eventos pasados se ignoran como antes', () => {
    expect(planificarSync([], [evento(PASADO)], HOY, T, []).crear).toEqual([]);
  });
});

describe('eventos con fecha inválida', () => {
  it('ignora eventos anteriores al 2000 (basura de 1970)', () => {
    const r = planificarSync([], [evento({ start: '1969-12-31', end: '1970-01-01' })], HOY, T, [], { historial: true });
    expect(r.crear).toEqual([]);
  });
});

describe('Despegar y fecha de creación', () => {
  it('ignora bloqueos largos de Despegar como los de Booking', () => {
    expect(planificarSync([], [evento({ origen: 'Despegar', start: '2027-04-01', end: '2027-06-01' })], HOY, T, []).crear).toEqual([]);
  });

  it('guarda la fecha de creación del evento', () => {
    const r = planificarSync([], [{ ...evento(), creado: '2027-02-01' }], HOY, T, []);
    expect(r.crear[0].creada).toBe('2027-02-01');
  });
});

describe('eventos que no son estadías', () => {
  it('ignora los eventos que empiezan con "Reunion" o "Reunión"', () => {
    const r = planificarSync([], [evento({ summary: 'Reunion(teo teo@gmail.com)' }), evento({ uid: 'u2', summary: 'Reunión con proveedor' })], HOY, T, []);
    expect(r.crear).toEqual([]);
  });
});

describe('descripción', () => {
  it('guarda la descripción y la actualiza si cambia', () => {
    const nueva = planificarSync([], [{ ...evento(), descripcion: 'seña paga' }], HOY, T, []);
    expect(nueva.crear[0].descripcion).toBe('seña paga');
    const cambio = planificarSync([fila({ descripcion: 'seña paga' })], [{ ...evento(), descripcion: 'seña y saldo pagos' }], HOY, T, []);
    expect(cambio.actualizar[0].descripcion).toBe('seña y saldo pagos');
  });

  it('con historial también completa datos de estadías ya realizadas', () => {
    const r = planificarSync([fila({ estado: 'Realizada', checkIn: '2027-02-10', checkOut: '2027-02-12', noches: 2, precio: 199800 })],
      [{ ...evento({ start: '2027-02-10', end: '2027-02-12' }), descripcion: 'pagó todo' }], HOY, T, [], { historial: true });
    expect(r.actualizar.map((f) => [f.estado, f.descripcion])).toEqual([['Realizada', 'pagó todo']]);
  });
});

describe('notas editadas en /admin', () => {
  const plan = (guardada: string, calendario?: string) =>
    planificarSync([fila({ descripcion: guardada })], [{ ...evento(), ...(calendario ? { descripcion: calendario } : {}) }], HOY, T, []);
  it('no se pierden si el calendario no tiene nota o si la agrandan', () => {
    expect(plan('94900 x noche').actualizar).toEqual([]);
    expect(plan('seña paga. 94900 x noche', 'seña paga').actualizar).toEqual([]);
  });
  it('si el calendario dice otra cosa, manda el calendario', () => {
    expect(plan('viejo', 'nuevo').actualizar[0].descripcion).toBe('nuevo');
  });
});

import { filaDesdeAirtable } from './sync';

describe('montos reales cargados a mano', () => {
  it('lee Monto (ARS) y Monto (USD) de Airtable', () => {
    const f = filaDesdeAirtable({ id: 'rec1', fields: { UID: 'u', 'Cabaña': 'cabana1', 'Monto (ARS)': 178000, 'Monto (USD)': 52.51 } });
    expect([f.montoArs, f.montoUsd]).toEqual([178000, 52.51]);
  });
});

describe('reserva pagada', () => {
  it('lee la casilla Pagada de Airtable', () => {
    expect(filaDesdeAirtable({ id: 'r', fields: { UID: 'u', Pagada: true } }).pagada).toBe(true);
    expect(filaDesdeAirtable({ id: 'r', fields: { UID: 'u' } }).pagada).toBeUndefined();
  });

  it('la sincronización no escribe la casilla Pagada', () => {
    const plan = planificarSync(
      [{ id: 'rec1', uid: 'u1', cabana: 'cabana1', origen: 'Google', huesped: 'Viejo', checkIn: '2027-03-10', checkOut: '2027-03-12', noches: 2, precio: 0, estado: 'Futura', pagada: true }],
      [{ uid: 'u1', cabana: 'cabana1', origen: 'Google', summary: 'Nuevo', start: '2027-03-10', end: '2027-03-12' }],
      '2027-03-01',
      [{ temporada: 'Media', meses: [3], precioNoche: 1 }],
      [],
    );
    expect(plan.actualizar).toHaveLength(1);
    expect('pagada' in plan.actualizar[0]).toBe(false);
  });
});

describe('datos editados desde /admin', () => {
  it('lee Personas', () => {
    const f = filaDesdeAirtable({ id: 'r', fields: { UID: 'u', Personas: 3 } });
    expect(f.personas).toBe(3);
  });
});

describe('huésped de Booking completado por mail', () => {
  it('la sincronización no borra el nombre (el calendario de Booking no lo trae)', () => {
    const plan = planificarSync(
      [{ id: 'rec1', uid: 'b1', cabana: 'cabana1', origen: 'Booking', huesped: 'Walther Ortega', checkIn: '2027-03-10', checkOut: '2027-03-12', noches: 2, precio: 2, estado: 'Futura' }],
      [{ uid: 'b1', cabana: 'cabana1', origen: 'Booking', summary: 'CLOSED - Not available', start: '2027-03-10', end: '2027-03-13' }],
      '2027-03-01',
      [{ temporada: 'Media', meses: [3], precioNoche: 1 }],
      [],
    );
    expect(plan.actualizar).toHaveLength(1);
    expect(plan.actualizar[0].huesped).toBe('Walther Ortega');
  });
});
