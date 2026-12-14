import { describe, expect, it } from 'vitest';
import { libresRestantes, resumenDelMes, type DatosResumen } from './resumen';
import type { FilaReserva } from './sync';

const T = [
  { temporada: 'Alta', meses: [1, 2, 7, 8], precioNoche: 99900 },
  { temporada: 'Media', meses: [12, 3, 9], precioNoche: 79900 },
  { temporada: 'Baja', meses: [4, 5, 6, 10, 11], precioNoche: 69900 },
];
const r = (p: Partial<FilaReserva>): FilaReserva => ({
  uid: p.uid ?? 'u', cabana: 'cabana1', origen: 'Google', huesped: 'Pablo', checkIn: '2027-03-10', checkOut: '2027-03-13',
  noches: 3, precio: 3 * 79900, estado: 'Futura', ...p,
});
const base = (p: Partial<DatosResumen> = {}): DatosResumen => ({
  hoy: '2027-03-11', tarifas: T, reservas: [], preReservas: [], recibos: [], registroPreReservas: [], gastos: [], ...p,
});

describe('resumenDelMes', () => {
  it('toma el mes en curso según hoy', () => {
    const s = resumenDelMes(base());
    expect([s.mes, s.desde, s.hasta]).toEqual(['2027-03', '2027-03-01', '2027-03-31']);
  });

  it('suma lo facturado del mes y lo separa por cabaña', () => {
    const s = resumenDelMes(base({
      reservas: [r({ uid: 'a' }), r({ uid: 'b', cabana: 'cabana2', checkIn: '2027-03-20', checkOut: '2027-03-22', noches: 2, precio: 2 * 79900 })],
    }));
    expect(s.totales.realizado).toBe(79900); // noche del 10 (ya pasó)
    expect(s.totales.aprox).toBe(79900 * 2 + 79900 * 2); // 11 y 12 de cab 1 + 20 y 21 de cab 2
    expect(s.totalMes).toBe(79900 * 5);
    expect(s.porCabana.map((c) => [c.cabana, c.realizado + c.aprox])).toEqual([['cabana1', 79900 * 3], ['cabana2', 79900 * 2], ['cabana3', 0]]);
  });

  it('compara lo realizado con los mismos días del mes anterior', () => {
    const s = resumenDelMes(base({
      reservas: [r({ uid: 'a' }), r({ uid: 'feb', checkIn: '2027-02-01', checkOut: '2027-02-03', noches: 2, precio: 2 * 99900, estado: 'Realizada' })],
    }));
    expect(s.totalMesAnterior).toBe(99900 * 2);
    expect(s.variacion).toBe(Math.round((79900 / (99900 * 2) - 1) * 100)); // solo lo realizado: la noche del 10
    expect(resumenDelMes(base(), '2027-05').variacion).toBeNull(); // mes futuro: nada realizado
  });

  it('sin facturación el mes anterior la variación es null', () => {
    expect(resumenDelMes(base({ reservas: [r({})] })).variacion).toBeNull();
  });

  it('acumula lo facturado día por día en todo el mes', () => {
    const s = resumenDelMes(base({ reservas: [r({})] }));
    expect(s.porDia).toHaveLength(31);
    expect(s.porDia[8].acumulado).toBe(0); // 9/3
    expect(s.porDia[9].acumulado).toBe(79900); // 10/3
    expect(s.porDia[30].acumulado).toBe(79900 * 3);
  });

  it('da la ocupación del mes y las noches libres que quedan por cabaña', () => {
    const s = resumenDelMes(base({ reservas: [r({})] }));
    expect(s.ocupacion).toEqual({ cabana1: 9.7, cabana2: 0, cabana3: 0 });
    // del 11 al 31 son 21 noches; cab 1 tiene ocupadas el 11 y el 12
    expect(s.libresRestantes).toEqual({ cabana1: 19, cabana2: 21, cabana3: 21 });
  });

  it('marca las noches ocupadas del mes con el huésped, sin las canceladas', () => {
    const s = resumenDelMes(base({ reservas: [r({}), r({ uid: 'x', cabana: 'cabana2', estado: 'Cancelada' })] }));
    expect(s.noches.cabana1).toEqual({ '2027-03-10': 'Pablo', '2027-03-11': 'Pablo', '2027-03-12': 'Pablo' });
    expect(s.noches.cabana2).toEqual({});
  });

  it('lista los próximos ingresos desde hoy, ordenados, hasta 5', () => {
    const reservas = ['2027-03-25', '2027-03-11', '2027-03-15', '2027-04-02', '2027-04-10', '2027-04-20', '2027-03-01'].map((d, i) =>
      r({ uid: `p${i}`, checkIn: d, checkOut: d, huesped: `H${i}` }),
    );
    const s = resumenDelMes(base({ reservas }));
    expect(s.proximos.map((p) => p.checkIn)).toEqual(['2027-03-11', '2027-03-15', '2027-03-25', '2027-04-02', '2027-04-10']);
  });

  it('sin nombre el huésped muestra el canal', () => {
    const s = resumenDelMes(base({ reservas: [r({ huesped: '', origen: 'Booking', checkIn: '2027-03-20', checkOut: '2027-03-22' })] }));
    expect(s.proximos[0].huesped).toBe('Reserva de Booking');
  });

  it('resta los gastos del mes a lo realizado', () => {
    const s = resumenDelMes(base({
      reservas: [r({})],
      gastos: [
        { fecha: '2027-03-05', concepto: 'limpieza', categoria: 'Limpieza', cabana: 'Ambas', monto: 10000 },
        { fecha: '2027-02-05', concepto: 'luz', categoria: 'Luz', cabana: 'Ambas', monto: 5000 },
      ],
    }));
    expect(s.gastos).toBe(10000);
    expect(s.ganancia).toBe(79900 - 10000);
  });

  it('cuenta las pre-reservas con ingreso en el mes por estado', () => {
    const pre = (uid: string, checkIn: string, estado: 'Pendiente' | 'Pagada' | 'Vencida') =>
      ({ uid, cabana: 'cabana1' as const, checkIn, checkOut: checkIn, precio: 0, estado });
    const s = resumenDelMes(base({
      registroPreReservas: [pre('1', '2027-03-20', 'Pendiente'), pre('2', '2027-03-05', 'Pagada'), pre('3', '2027-04-05', 'Vencida')],
    }));
    expect(s.preReservas).toEqual({ pendientes: 1, pagadas: 1, vencidas: 0 });
  });
});

describe('reservas por cobrar', () => {
  const recibo = (reservaUid: string, recibido: number) => ({
    numero: '1', fecha: '2027-03-10', huesped: '', cabana: 'cabana1' as const, checkIn: '', checkOut: '', total: 0, recibido, reservaUid,
  });

  it('lista las no pagadas con ingreso entre hace 3 días y hoy, con lo recibido', () => {
    const reservas = ['2027-03-07', '2027-03-08', '2027-03-11', '2027-03-12'].map((d, i) => r({ uid: `c${i}`, checkIn: d, checkOut: '2027-03-15' }));
    const s = resumenDelMes(base({ reservas, recibos: [recibo('c1', 50000)] }));
    expect(s.porCobrar.map((p) => [p.uid, p.recibido])).toEqual([['c1', 50000], ['c2', 0]]);
  });

  it('no muestra las pagadas ni las canceladas', () => {
    const s = resumenDelMes(base({
      reservas: [r({ uid: 'p', checkIn: '2027-03-10', pagada: true }), r({ uid: 'x', checkIn: '2027-03-10', estado: 'Cancelada' })],
    }));
    expect(s.porCobrar).toEqual([]);
  });

  it('la lista es siempre respecto de hoy, aunque se mire otro mes', () => {
    const s = resumenDelMes(base({ reservas: [r({ uid: 'c', checkIn: '2027-03-10' })] }), '2027-05');
    expect(s.porCobrar.map((p) => p.uid)).toEqual(['c']);
  });

  it('marca las noches de las reservas pagadas', () => {
    const s = resumenDelMes(base({ reservas: [r({ uid: 'p', pagada: true }), r({ uid: 'n', cabana: 'cabana2' })] }));
    expect(s.nochesPagadas).toEqual({ cabana1: ['2027-03-10', '2027-03-11', '2027-03-12'], cabana2: [], cabana3: [] });
  });
});

describe('libresRestantes', () => {
  const ocupadas = new Set(['2027-03-05', '2027-03-20', '2027-03-21']);
  it('cuenta desde hoy hasta fin de mes las noches no ocupadas', () => {
    expect(libresRestantes('2027-03-01', '2027-03-31', '2027-03-11', ocupadas)).toBe(19);
  });
  it('un mes pasado da 0 y uno futuro cuenta todo el mes', () => {
    expect(libresRestantes('2027-02-01', '2027-02-28', '2027-03-11', ocupadas)).toBe(0);
    expect(libresRestantes('2027-04-01', '2027-04-30', '2027-03-11', ocupadas)).toBe(30);
  });
});

describe('Cabaña 3 en el resumen', () => {
  it('antes de enero 2027 no aparece; desde enero sí', () => {
    const base = { hoy: '2026-12-05', tarifas: [], reservas: [], preReservas: [], recibos: [], registroPreReservas: [], gastos: [] };
    expect(resumenDelMes(base, '2026-12').cabanas).toEqual(['cabana1', 'cabana2']);
    expect(resumenDelMes(base, '2026-12').porCabana.map((c) => c.cabana)).toEqual(['cabana1', 'cabana2']);
    expect(resumenDelMes(base, '2027-01').cabanas).toEqual(['cabana1', 'cabana2', 'cabana3']);
  });

  it('en diciembre 2026 la Cabaña 3 no tiene noches libres', () => {
    const base = { hoy: '2026-12-05', tarifas: [], reservas: [], preReservas: [], recibos: [], registroPreReservas: [], gastos: [] };
    expect(resumenDelMes(base, '2026-12').libresRestantes.cabana3).toBe(0);
  });
});

describe('resumenDelMes con otro mes', () => {
  const reservas = [
    r({ uid: 'feb', checkIn: '2027-02-01', checkOut: '2027-02-03', noches: 2, precio: 2 * 99900, estado: 'Realizada' }),
    r({ uid: 'ene', checkIn: '2027-01-30', checkOut: '2027-02-01', noches: 2, precio: 2 * 99900, estado: 'Realizada' }),
    r({ uid: 'abr', checkIn: '2027-04-10', checkOut: '2027-04-12', noches: 2, precio: 2 * 69900 }),
  ];

  it('un mes pasado: sus totales, sin noches libres restantes y la lista de ingresos de ese mes', () => {
    const s = resumenDelMes(base({ reservas }), '2027-02');
    expect([s.mes, s.desde, s.hasta, s.esMesActual]).toEqual(['2027-02', '2027-02-01', '2027-02-28', false]);
    expect(s.totales.realizado).toBe(99900 * 2);
    expect(s.totalMesAnterior).toBe(99900 * 2); // 30 y 31 de enero
    expect(s.libresRestantes).toEqual({ cabana1: 0, cabana2: 0, cabana3: 0 });
    expect(s.proximos.map((p) => p.checkIn)).toEqual(['2027-02-01']);
  });

  it('un mes futuro: todas sus noches libres se cuentan', () => {
    const s = resumenDelMes(base({ reservas }), '2027-04');
    expect(s.libresRestantes).toEqual({ cabana1: 28, cabana2: 30, cabana3: 30 });
    expect(s.totales.aprox).toBe(69900 * 2);
  });

  it('enero compara con diciembre del año anterior', () => {
    const s = resumenDelMes(base({ reservas: [r({ uid: 'dic', checkIn: '2026-12-30', checkOut: '2027-01-01', noches: 2, precio: 2 * 79900, estado: 'Realizada' })] }), '2027-01');
    expect(s.totalMesAnterior).toBe(79900 * 2);
  });

  it('un mes inválido usa el mes en curso', () => {
    expect(resumenDelMes(base(), '2027-13').mes).toBe('2027-03');
  });
});
