import { describe, expect, it } from 'vitest';
import {
  anticipacionPorTemporada,
  canalDe,
  ganancia,
  huespedesQueVuelven,
  nombreHuesped,
  nombreVisible,
  origenes,
  planificarPreReservas,
  resumenPreReservas,
  type FilaGasto,
  type FilaPreReserva,
} from './analisis';
import type { FilaReserva } from './sync';
import type { Tarifa } from './tarifas';

const T: Tarifa[] = [
  { temporada: 'Alta', meses: [1, 2, 7, 8], precioNoche: 99900 },
  { temporada: 'Media', meses: [12, 3, 9], precioNoche: 79900 },
  { temporada: 'Baja', meses: [4, 5, 6, 10, 11], precioNoche: 69900 },
];

const r = (p: Partial<FilaReserva> = {}): FilaReserva => ({
  uid: 'u', cabana: 'cabana1', origen: 'Google', huesped: '', checkIn: '2027-03-10', checkOut: '2027-03-12',
  noches: 2, precio: 200, estado: 'Futura', ...p,
});
const RANGO = { desde: '2027-01-01', hasta: '2027-12-31' };

describe('canal de cada reserva', () => {
  it('Booking y Despegar salen del calendario de origen', () => {
    expect(canalDe(r({ origen: 'Booking' }))).toBe('Booking');
    expect(canalDe(r({ origen: 'Despegar' }))).toBe('Despegar');
  });
  it('Ellie: evento de Google que empieza con "Reserva cabania"', () => {
    expect(canalDe(r({ huesped: 'Reserva cabania1 - Pablo - 2 día(s)' }))).toBe('Ellie');
  });
  it('el resto de Google es directo', () => {
    expect(canalDe(r({ huesped: 'Juan Insaurralde - cab2' }))).toBe('Directo');
  });
});

describe('origenes', () => {
  it('suma reservas, noches y facturado por canal, sin canceladas', () => {
    const o = origenes(
      [
        r({ uid: 'a', origen: 'Booking', checkOut: '2027-03-13', noches: 3, precio: 300 }),
        r({ uid: 'b', huesped: 'Reserva cabania1 - Ana', noches: 2, precio: 200 }),
        r({ uid: 'c', huesped: 'Ana', estado: 'Cancelada' }),
      ],
      RANGO.desde,
      RANGO.hasta,
    );
    expect(o).toEqual([
      { canal: 'Booking', reservas: 1, noches: 3, facturado: 300 },
      { canal: 'Ellie', reservas: 1, noches: 2, facturado: 200 },
      { canal: 'Despegar', reservas: 0, noches: 0, facturado: 0 },
      { canal: 'Directo', reservas: 0, noches: 0, facturado: 0 },
    ]);
  });
});

describe('origenes por noche', () => {
  it('una estadía que cruza de mes cuenta solo las noches y la plata del período', () => {
    const cruza = r({ origen: 'Booking', checkIn: '2026-12-25', checkOut: '2027-01-05', noches: 11, precio: 958900 });
    expect(origenes([cruza], '2026-12-01', '2026-12-31')[0]).toEqual({ canal: 'Booking', reservas: 1, noches: 7, facturado: 610209 });
    expect(origenes([cruza], '2027-01-01', '2027-01-31')[0]).toEqual({ canal: 'Booking', reservas: 1, noches: 4, facturado: 348691 });
    expect(origenes([cruza], '2027-01-05', '2027-01-31')[0].reservas).toBe(0);
  });
});

describe('nombreVisible', () => {
  it('separa el nombre de las notas del título y conserva mayúsculas', () => {
    expect(nombreVisible('Alex leonel - cab2 20000 99900 x noche')).toBe('Alex leonel');
    expect(nombreVisible('Valeria Soto - 240 usd')).toBe('Valeria Soto');
    expect(nombreVisible('Reserva cabania1 - Pablo Garcia - 2 día(s) en cabania1')).toBe('Pablo Garcia');
    expect(nombreVisible('')).toBe('');
  });
});

describe('anticipacionPorTemporada', () => {
  it('promedia días entre la creación y el check-in, por temporada del check-in', () => {
    const a = anticipacionPorTemporada(
      [
        r({ uid: 'a', checkIn: '2027-03-10', creada: '2027-02-28' }), // 10 días, Media
        r({ uid: 'b', checkIn: '2027-03-20', creada: '2027-03-10' }), // 10 días, Media
        r({ uid: 'c', checkIn: '2027-01-30', creada: '2027-01-01' }), // 29 días, Alta
        r({ uid: 'd', checkIn: '2027-05-01' }), // sin fecha de creación: no cuenta
      ],
      T,
      RANGO.desde,
      RANGO.hasta,
    );
    expect(a).toEqual([
      { temporada: 'Alta', reservas: 1, diasPromedio: 29 },
      { temporada: 'Media', reservas: 2, diasPromedio: 10 },
      { temporada: 'Baja', reservas: 0, diasPromedio: 0 },
    ]);
  });
});

describe('huéspedes', () => {
  it('normaliza el nombre del título del evento', () => {
    expect(nombreHuesped('Reserva cabania1 - Pablo Garcia - 2 día(s) en cabania1')).toBe('pablo garcia');
    expect(nombreHuesped('Juan Insaurralde - cab2 90000')).toBe('juan insaurralde');
    expect(nombreHuesped('CLOSED - Not available')).toBe('');
  });

  it('lista a quien tiene más de una estadía', () => {
    const h = huespedesQueVuelven([
      r({ uid: 'a', huesped: 'Juan Perez - cab2', checkIn: '2026-01-10' }),
      r({ uid: 'b', huesped: 'Reserva cabania1 - Juan Perez - 2 día(s)', checkIn: '2027-02-10' }),
      r({ uid: 'c', huesped: 'Ana', checkIn: '2027-02-10' }),
      r({ uid: 'd', huesped: 'Juan Perez', estado: 'Cancelada' }),
    ]);
    expect(h).toEqual([{ nombre: 'juan perez', estadias: 2, ultima: '2027-02-10' }]);
  });
});

describe('pre-reservas', () => {
  const pre = (p: Partial<FilaPreReserva> = {}): FilaPreReserva => ({
    uid: 'p1', cabana: 'cabana1', checkIn: '2027-03-10', checkOut: '2027-03-12', precio: 159800, estado: 'Pendiente', ...p,
  });

  it('registra una pre-reserva nueva como Pendiente con precio', () => {
    const plan = planificarPreReservas([], [{ eventId: 'p1', cabana: 'cabana1', checkIn: '2027-03-10', checkOut: '2027-03-12' }], [], T);
    expect(plan.crear).toEqual([{ uid: 'p1', cabana: 'cabana1', checkIn: '2027-03-10', checkOut: '2027-03-12', precio: 159800, estado: 'Pendiente' }]);
  });

  it('si desaparece y hay reserva superpuesta en la misma cabaña: Pagada', () => {
    const plan = planificarPreReservas([pre({ id: 'rec1' })], [], [r({ checkIn: '2027-03-10', checkOut: '2027-03-12' })], T);
    expect(plan.actualizar.map((x) => x.estado)).toEqual(['Pagada']);
  });

  it('si desaparece sin reserva: Vencida', () => {
    const plan = planificarPreReservas([pre({ id: 'rec1' })], [], [], T);
    expect(plan.actualizar.map((x) => x.estado)).toEqual(['Vencida']);
  });

  it('una que sigue en el calendario no cambia', () => {
    const plan = planificarPreReservas([pre({ id: 'rec1' })], [{ eventId: 'p1', cabana: 'cabana1', checkIn: '2027-03-10', checkOut: '2027-03-12' }], [], T);
    expect(plan).toEqual({ crear: [], actualizar: [] });
  });

  it('resumen: cuántas vencen, cuánto valían y la tasa de pago', () => {
    expect(
      resumenPreReservas([pre({ estado: 'Vencida', precio: 100 }), pre({ estado: 'Pagada' }), pre({ estado: 'Pagada' }), pre({ estado: 'Pendiente' })]),
    ).toEqual({ pendientes: 1, pagadas: 2, vencidas: 1, valorVencidas: 100, tasaPago: 66.7 });
  });
});

describe('ganancia', () => {
  const g = (p: Partial<FilaGasto>): FilaGasto => ({ fecha: '2027-03-05', concepto: 'x', categoria: 'Limpieza', cabana: 'Ambas', monto: 100, ...p });

  it('resta los gastos del período al facturado y a lo cobrado', () => {
    const res = ganancia({
      gastos: [g({}), g({ categoria: 'Luz', monto: 50 }), g({ fecha: '2026-12-01', monto: 999 })],
      facturado: 1000,
      cobrado: 400,
      desde: '2027-01-01',
      hasta: '2027-12-31',
    });
    expect(res).toEqual({ gastos: 150, porCategoria: { Limpieza: 100, Luz: 50 }, gananciaFacturado: 850, gananciaCobrado: 250 });
  });

  it('con filtro de cabaña cuenta sus gastos y los compartidos repartidos entre las cabañas abiertas', () => {
    const res = ganancia({
      gastos: [g({ cabana: 'cabana1', monto: 100 }), g({ cabana: 'cabana2', monto: 70 }), g({ cabana: 'Ambas', monto: 60 })],
      facturado: 0, cobrado: 0, desde: '2027-01-01', hasta: '2027-12-31', cabana: 'cabana1',
    });
    expect(res.gastos).toBe(120); // 100 + 60/3 (en 2027 hay tres cabañas)
  });

  it('antes de enero 2027 los compartidos se reparten entre dos y la Cabaña 3 no lleva parte', () => {
    const gastos = [g({ fecha: '2026-12-10', cabana: 'Ambas', monto: 40 })];
    const base = { gastos, facturado: 0, cobrado: 0, desde: '2026-12-01', hasta: '2026-12-31' };
    expect(ganancia({ ...base, cabana: 'cabana1' }).gastos).toBe(20);
    expect(ganancia({ ...base, cabana: 'cabana3' }).gastos).toBe(0);
  });
});

describe('Ellie por código de reserva', () => {
  it('una reserva con "Código: BV-" en la descripción es de Ellie', () => {
    expect(canalDe(r({ huesped: 'fabio balda', descripcion: 'Reserva de cabania1\nCódigo: BV-RT6RV' }))).toBe('Ellie');
  });
});
