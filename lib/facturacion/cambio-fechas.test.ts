import { describe, expect, it } from 'vitest';
import { cambioDeFechas, fechasValidas } from './cambio-fechas';
import { filaDesdeAirtable, planificarSync, type FilaReserva } from './sync';
import type { EventoCabana } from './eventos';
import type { Tarifa } from './tarifas';

const T: Tarifa[] = [
  { temporada: 'Alta', meses: [2], precioNoche: 200 },
  { temporada: 'Media', meses: [3], precioNoche: 100 },
];
const HOY = '2027-03-01';
const fila = (p: Partial<FilaReserva> = {}): FilaReserva => ({
  id: 'rec1', uid: 'u1', cabana: 'cabana1', origen: 'Google', huesped: 'Pablo',
  checkIn: '2027-03-10', checkOut: '2027-03-12', noches: 2, precio: 200, estado: 'Futura', ...p,
});
const evento = (p: Partial<EventoCabana> = {}): EventoCabana => ({
  uid: 'u1', summary: 'Pablo', start: '2027-03-10', end: '2027-03-12', cabana: 'cabana1', origen: 'Google', ...p,
});

describe('cambioDeFechas', () => {
  it('recalcula noches y precio, también cruzando de mes', () => {
    expect(cambioDeFechas(fila(), '2027-02-27', '2027-03-03', HOY, T)).toEqual({
      checkIn: '2027-02-27', checkOut: '2027-03-03', noches: 4, precio: 600, estado: 'Futura',
    });
  });
  it('en una estadía realizada mantiene su precio por noche', () => {
    const r = cambioDeFechas(fila({ estado: 'Realizada', precio: 90, noches: 3 }), '2027-02-10', '2027-02-12', HOY, T);
    expect([r.noches, r.precio, r.estado]).toEqual([2, 60, 'Realizada']);
  });
  it('ajusta el estado, salvo en las canceladas', () => {
    expect(cambioDeFechas(fila(), '2027-02-10', '2027-03-01', HOY, T).estado).toBe('Realizada');
    expect(cambioDeFechas(fila({ estado: 'Cancelada' }), '2027-02-10', '2027-02-12', HOY, T).estado).toBe('Cancelada');
  });
  it('rechaza fechas inválidas, iguales o al revés', () => {
    expect(fechasValidas('2027-03-10', '2027-03-11')).toBe(true);
    for (const [a, b] of [['2027-03-10', '2027-03-10'], ['2027-03-11', '2027-03-10'], ['2027-02-31', '2027-03-10'], ['', '2027-03-10']]) {
      expect(fechasValidas(a, b)).toBe(false);
    }
  });
});

describe('la sincronización respeta las fechas cargadas a mano', () => {
  const manual = (p: Partial<FilaReserva> = {}) => fila({ checkOut: '2027-03-14', noches: 4, precio: 400, fechasManuales: true, ...p });

  it('lee la casilla de Airtable', () => {
    expect(filaDesdeAirtable({ id: 'r', fields: { 'Fechas a mano': true } }).fechasManuales).toBe(true);
  });
  it('no las pisa con las del calendario', () => {
    expect(planificarSync([manual()], [evento()], HOY, T, [])).toEqual({ crear: [], actualizar: [] });
  });
  it('sigue tomando los otros cambios del calendario', () => {
    const [f] = planificarSync([manual()], [evento({ summary: 'Pablo G' })], HOY, T, []).actualizar;
    expect([f.huesped, f.checkOut, f.noches]).toEqual(['Pablo G', '2027-03-14', 4]);
  });
  it('estadía alargada: no se cancela cuando el evento original termina o desaparece', () => {
    const r = manual({ checkIn: '2027-02-26', checkOut: '2027-03-03', noches: 5, precio: 800 });
    expect(planificarSync([r], [evento({ start: '2027-02-26', end: '2027-03-01' })], HOY, T, []).actualizar).toEqual([]);
    expect(planificarSync([r], [], HOY, T, []).actualizar).toEqual([]);
  });
  it('estadía acortada: pasa a Realizada con sus fechas', () => {
    const r = manual({ checkIn: '2027-02-26', checkOut: '2027-03-01', noches: 3 });
    const [f] = planificarSync([r], [evento({ start: '2027-02-26', end: '2027-03-05' })], HOY, T, []).actualizar;
    expect([f.estado, f.checkOut]).toEqual(['Realizada', '2027-03-01']);
  });
  it('si se borra del calendario antes de empezar, se cancela', () => {
    expect(planificarSync([manual()], [], HOY, T, []).actualizar.map((f) => f.estado)).toEqual(['Cancelada']);
  });
  it('cuando el calendario coincide, vuelve a mandar el calendario', () => {
    const [f] = planificarSync([manual()], [evento({ end: '2027-03-14' })], HOY, T, []).actualizar;
    expect(f.fechasManuales).toBe(false);
  });
});

describe('Booking recorta las estadías en curso', () => {
  // Entró hace dos días por 4 noches; el calendario de Booking ya la muestra desde hoy.
  const enCurso = fila({ origen: 'Booking', huesped: '', checkIn: '2027-02-27', checkOut: '2027-03-03', noches: 4, precio: 600 });
  const recortado = (p: Partial<EventoCabana> = {}) =>
    evento({ origen: 'Booking', summary: 'CLOSED', start: HOY, end: '2027-03-03', ...p });

  it('conserva el check-in y las noches', () => {
    expect(planificarSync([enCurso], [recortado()], HOY, T, [])).toEqual({ crear: [], actualizar: [] });
  });
  it('tampoco la duplica ni cancela si viene con otro UID', () => {
    expect(planificarSync([enCurso], [recortado({ uid: 'otro' })], HOY, T, [])).toEqual({ crear: [], actualizar: [] });
  });
  it('sí toma un cambio de check-out', () => {
    const [f] = planificarSync([enCurso], [recortado({ end: '2027-03-04' })], HOY, T, []).actualizar;
    expect([f.checkIn, f.checkOut, f.noches]).toEqual(['2027-02-27', '2027-03-04', 5]);
  });
  it('una reserva nueva que empieza hoy no se mezcla con la que sale hoy', () => {
    const sale = fila({ uid: 'u0', origen: 'Booking', huesped: '', checkIn: '2027-02-27', checkOut: HOY });
    const r = planificarSync([sale], [recortado({ uid: 'nueva' })], HOY, T, []);
    expect(r.crear.map((f) => [f.uid, f.checkIn])).toEqual([['nueva', HOY]]);
  });
});
