import { describe, expect, it } from 'vitest';
import { mismoNombre, parsearCsvBooking, planificarImportBooking, type ReservaConNumero } from './booking-csv';

const CAB = `"Booking number","Invoice number","Booked on","Check-in","Check-out","Booker name","Guest name","Rooms","Persons","Room nights","Commission %","Original amount","Final amount","Commission amount","Status","Guest request","Currency","Hotel id","Property name","City","Country"`;
const fila = (n: string, ci: string, co: string, nombre: string, p: string, monto: string, com: string, estado: string) =>
  `"${n}","1","1970-01-01T00:00","${ci}","${co}","${nombre}","${nombre}","1","${p}","0","15.00","${monto}","${monto}","${com}","${estado}","","USD","10717290","Preciosa Casa","San Rafael","Argentina"`;

const CSV = [
  CAB,
  fila('5879811603', '2026-02-02', '2026-02-06', 'Saul  Sanchez', '3', '208.8000', '41.7600', 'OK'),
  fila('5495465392', '2026-02-14', '2026-02-15', 'Garrido Carla', '2', '0.0000', '0.0000', 'CANCELLED'),
  fila('5601389255', '2026-02-14', '2026-02-15', 'Maradona Cristian', '2', '0.0000', '0.0000', 'CANCELLED'),
].join('\r\n') + '\r\n';

const reserva = (over: Partial<ReservaConNumero>): ReservaConNumero => ({
  id: 'rec1', uid: 'u1', cabana: 'cabana2', origen: 'Booking', huesped: '', checkIn: '2026-02-02', checkOut: '2026-02-06',
  noches: 4, precio: 0, estado: 'Realizada', ...over,
});

describe('parsearCsvBooking', () => {
  it('lee las filas del CSV de Booking', () => {
    const filas = parsearCsvBooking(CSV);
    expect(filas).toHaveLength(3);
    expect(filas[0]).toEqual({
      numero: '5879811603', cabana: 'cabana2', huesped: 'Saul Sanchez', checkIn: '2026-02-02', checkOut: '2026-02-06',
      personas: 3, montoUsd: 252.65, ivaUsd: 43.85, comisionUsd: 41.76, cancelada: false,
    });
    expect(filas[1].cancelada).toBe(true);
  });

  it('la cabaña 2 suma el 21% de IVA al total; la cabaña 1 no', () => {
    expect(parsearCsvBooking(CSV)[0]).toMatchObject({ montoUsd: 252.65, ivaUsd: 43.85, comisionUsd: 41.76 });
    const cab1 = parsearCsvBooking(CSV.replace(/10717290/g, '9369790'))[0];
    expect(cab1).toMatchObject({ cabana: 'cabana1', montoUsd: 208.8, ivaUsd: 0 });
  });

  it('si el hotel id es otro, reconoce la cabaña 2 por el nombre del aviso', () => {
    const csv = CSV.replace(/10717290/g, '1').replace(/Preciosa Casa/g, 'Preciosa Casa con Terraza al Valle Grande');
    expect(parsearCsvBooking(csv)[0].cabana).toBe('cabana2');
  });

  it('rechaza un aviso desconocido', () => {
    expect(() => parsearCsvBooking(CSV.replace(/10717290/g, '1'))).toThrow(/Hotel id/);
  });
});

describe('planificarImportBooking', () => {
  const csv = parsearCsvBooking(CSV);

  it('completa la reserva existente por fechas y crea las canceladas que faltan', () => {
    const plan = planificarImportBooking([reserva({})], csv, '2026-12-07');
    expect(plan.actualizar).toEqual([{
      id: 'rec1', numero: '5879811603',
      fields: { 'Nro Booking': '5879811603', 'Huésped': 'Saul Sanchez', Personas: 3, 'Monto (USD)': 252.65, 'Comisión (USD)': 41.76 },
    }]);
    expect(plan.crear.map((c) => c.numero)).toEqual(['5495465392', '5601389255']);
    expect(plan.crear[0].fields).toMatchObject({ UID: 'booking-5495465392', Estado: 'Cancelada', Noches: 1, 'Cabaña': 'cabana2' });
  });

  it('dos canceladas con las mismas fechas no usan la misma fila', () => {
    const existentes = [reserva({ id: 'recA', checkIn: '2026-02-14', checkOut: '2026-02-15', estado: 'Cancelada' })];
    const plan = planificarImportBooking(existentes, csv, '2026-12-07');
    expect(plan.actualizar.filter((a) => a.id === 'recA')).toHaveLength(1);
    expect(plan.crear.map((c) => c.numero)).toEqual(['5879811603', '5601389255']);
  });

  it('volver a importar no cambia nada (busca por número)', () => {
    const existentes = [reserva({ nroBooking: '5879811603', huesped: 'Saul Sanchez', personas: 3, montoUsd: 252.65, comisionUsd: 41.76, checkIn: '2026-01-01' })];
    const plan = planificarImportBooking(existentes, [csv[0]], '2026-12-07');
    expect(plan).toEqual({ actualizar: [], crear: [], sinCambios: ['5879811603'], consultar: [] });
  });

  it('no toca reservas de otra cabaña', () => {
    const plan = planificarImportBooking([reserva({ id: 'rec2', cabana: 'cabana1' })], [csv[0]], '2026-12-07');
    expect(plan.actualizar).toEqual([]);
    expect(plan.crear).toHaveLength(1);
  });

  it('une con una fila Google de mismas fechas y nombre parecido, y la pasa a Booking', () => {
    const plan = planificarImportBooking([reserva({ origen: 'Google', huesped: 'saul sánchez' })], [csv[0]], '2026-12-07');
    expect(plan.actualizar[0].fields).toMatchObject({ Origen: 'Booking', 'Nro Booking': '5879811603' });
  });

  it('mismas fechas pero otro nombre en Google: queda para consultar', () => {
    const plan = planificarImportBooking([reserva({ origen: 'Google', huesped: 'Elias' })], [csv[0]], '2026-12-07');
    expect(plan.actualizar).toEqual([]);
    expect(plan.crear).toEqual([]);
    expect(plan.consultar[0].numero).toBe('5879811603');
  });

  it('fechas superpuestas: queda para consultar', () => {
    const plan = planificarImportBooking([reserva({ origen: 'Google', huesped: 'Saul', checkOut: '2026-02-07' })], [csv[0]], '2026-12-07');
    expect(plan.consultar[0].motivo).toMatch(/superpone/);
  });

  it('una cancelada no toca la fila Google realizada: crea su fila Cancelada', () => {
    const existentes = [reserva({ origen: 'Google', huesped: 'Carla Garrido', checkIn: '2026-02-14', checkOut: '2026-02-15' })];
    const plan = planificarImportBooking(existentes, [csv[1]], '2026-12-07');
    expect(plan.actualizar).toEqual([]);
    expect(plan.crear[0].fields).toMatchObject({ Estado: 'Cancelada', Origen: 'Booking' });
  });

  it('mismoNombre compara sin tildes y por palabras', () => {
    expect(mismoNombre('Matiano Calvete', 'Mariano Javier Calvete')).toBe(true);
    expect(mismoNombre('Lucia Caruzo', 'Lucía Belén Caruso')).toBe(true);
    expect(mismoNombre('Giserla', 'Rodríguez Griselda')).toBe(false);
  });
});
