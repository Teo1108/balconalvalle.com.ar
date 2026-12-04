import { describe, expect, it } from 'vitest';
import { cabanaDelMail, parsearLlegadas, planificarHuespedesBooking } from './booking-mail';
import type { FilaReserva } from './sync';

// Texto real (plano) del resumen diario de llegadas de Booking.
const MAIL = `Este es el resumen diario de las llegadas a Balcon al Valle Grande, San
Rafael Mendoza. Incluye las reservas con fecha de llegada hoy o mañana.

Llegan mañana: 20 nov 2026
1 reserva
Reserva Nombre del huésped Llegada Salida
6799083213
<https://admin.booking.com/hotel/hoteladmin/extranet_ng/manage/booking.html?res_id=6799083213&hotel_id=9369790&lang>
Walther
Ortega 20 Nov 2026 21 Nov 2026

Para ver y gestionar todas tus reservas, ve a la extranet de Booking.com`;

describe('parsearLlegadas', () => {
  it('saca número, huésped y fechas del resumen de llegadas', () => {
    expect(parsearLlegadas(MAIL)).toEqual([
      { reserva: '6799083213', huesped: 'Walther Ortega', checkIn: '2026-11-20', checkOut: '2026-11-21' },
    ]);
  });

  it('lee varias reservas y meses en castellano', () => {
    const texto = `Reserva Nombre del huésped Llegada Salida
1111111111 Ana Pérez 30 dic 2026 2 ene 2027
2222222222 <https://x> John Smith 5 Jan 2027 9 Jan 2027`;
    expect(parsearLlegadas(texto)).toEqual([
      { reserva: '1111111111', huesped: 'Ana Pérez', checkIn: '2026-12-30', checkOut: '2027-01-02' },
      { reserva: '2222222222', huesped: 'John Smith', checkIn: '2027-01-05', checkOut: '2027-01-09' },
    ]);
  });

  it('un mail sin reservas no devuelve nada', () => {
    expect(parsearLlegadas('Hola, no hay llegadas')).toEqual([]);
  });
});

describe('planificarHuespedesBooking', () => {
  const r = (p: Partial<FilaReserva>): FilaReserva => ({
    id: 'rec1', uid: 'b1', cabana: 'cabana1', origen: 'Booking', huesped: '', checkIn: '2026-11-20', checkOut: '2026-11-21',
    noches: 1, precio: 0, estado: 'Futura', ...p,
  });
  const llegada = { reserva: '6799083213', huesped: 'Walther Ortega', checkIn: '2026-11-20', checkOut: '2026-11-21' };

  it('completa el huésped de la reserva de Booking con esas fechas', () => {
    const plan = planificarHuespedesBooking([r({})], [llegada]);
    expect(plan.actualizar).toEqual([{ id: 'rec1', huesped: 'Walther Ortega' }]);
  });

  it('si las dos cabañas tienen Booking con las mismas fechas, no adivina', () => {
    const plan = planificarHuespedesBooking([r({}), r({ id: 'rec2', uid: 'b2', cabana: 'cabana2' })], [llegada]);
    expect(plan.actualizar).toEqual([]);
    expect(plan.ambiguas).toEqual(['6799083213']);
  });

  it('no toca reservas de Google, canceladas ni las que ya tienen ese nombre', () => {
    const plan = planificarHuespedesBooking(
      [r({ origen: 'Google' }), r({ id: 'rec2', estado: 'Cancelada' }), r({ id: 'rec3', huesped: 'Walther Ortega' })],
      [llegada],
    );
    expect(plan.actualizar).toEqual([]);
    expect(plan.sinReserva).toEqual([]);
  });

  it('informa las llegadas sin reserva en Airtable', () => {
    expect(planificarHuespedesBooking([], [llegada]).sinReserva).toEqual(['6799083213']);
  });
});

describe('cabaña según el aviso de Booking del mail', () => {
  it('Preciosa Casa con Terraza es la Cabaña 2', () => {
    expect(cabanaDelMail('Reservations ... for Preciosa Casa con Terraza al Valle Grande, San Rafael Mendoza de 1 a 5 Personas')).toBe('cabana2');
  });
  it('Balcon al Valle Grande es la Cabaña 1', () => {
    expect(cabanaDelMail(MAIL)).toBe('cabana1');
  });
  it('sin nombre conocido no se sabe', () => {
    expect(cabanaDelMail('hola')).toBeUndefined();
  });

  it('con la cabaña del mail se resuelve aunque las dos tengan las mismas fechas', () => {
    const r = (id: string, cabana: 'cabana1' | 'cabana2'): FilaReserva => ({
      id, uid: id, cabana, origen: 'Booking', huesped: '', checkIn: '2026-11-20', checkOut: '2026-11-21', noches: 1, precio: 0, estado: 'Futura',
    });
    const llegada = { reserva: '6799083213', huesped: 'Walther Ortega', checkIn: '2026-11-20', checkOut: '2026-11-21' };
    const plan = planificarHuespedesBooking([r('rec1', 'cabana1'), r('rec2', 'cabana2')], [llegada], 'cabana2');
    expect(plan.actualizar).toEqual([{ id: 'rec2', huesped: 'Walther Ortega' }]);
  });
});
