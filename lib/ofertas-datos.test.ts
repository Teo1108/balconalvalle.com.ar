import { beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ listar: vi.fn(), crear: vi.fn(), borrar: vi.fn(), mes: vi.fn(), tarifas: vi.fn() }));

vi.mock('@/lib/facturacion/airtable', () => ({ ...m, TABLAS: { ofertas: 'tblOfertas' } }));
vi.mock('@/lib/facturacion/sync', () => ({ leerTarifas: m.tarifas }));
vi.mock('@/lib/disponibilidad', async (original) => ({
  ...(await original<typeof import('./disponibilidad')>()),
  getMonthAvailability: m.mes,
  todayAR: () => '2026-12-26',
}));

import { guardarOferta, nochesOcupadas, ofertasPublicas } from './ofertas-datos';

const fila = (id: string, campos: object = {}) => ({
  id,
  fields: { 'Código': 'BALCON', 'Cabaña': 'cabana1', 'Check-in': '2027-01-12', 'Check-out': '2027-01-14', 'Descuento (%)': 15, ...campos },
});
const ocupadas = (cab1: string[] | null, cab2: string[] | null = []) => [
  { id: 'cabana1', name: 'Cabaña 1', busyNights: cab1 },
  { id: 'cabana2', name: 'Cabaña 2', busyNights: cab2 },
];

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  m.tarifas.mockResolvedValue([{ temporada: 'Alta', meses: [1, 2], precioNoche: 99900 }]);
  m.mes.mockResolvedValue(ocupadas([]));
});

describe('ofertas que salen en la web', () => {
  it('muestra la oferta con el precio real de Tarifas', async () => {
    m.listar.mockResolvedValue([fila('rec1')]);
    expect(await ofertasPublicas()).toEqual([
      { cabana: 'Cabaña 1', desde: '2027-01-12', hasta: '2027-01-14', precioNormal: 199800, descuento: 15, codigo: 'BALCON' },
    ]);
  });

  it('la oculta si se vendió una noche, si ya pasó o si no se pudo leer el calendario', async () => {
    m.listar.mockResolvedValue([fila('rec1')]);
    m.mes.mockResolvedValue(ocupadas(['2027-01-13']));
    expect(await ofertasPublicas()).toEqual([]);
    m.mes.mockResolvedValue(ocupadas(null));
    expect(await ofertasPublicas()).toEqual([]);
    m.mes.mockResolvedValue(ocupadas([]));
    m.listar.mockResolvedValue([fila('rec1', { 'Check-in': '2026-12-25', 'Check-out': '2026-12-28' })]);
    expect(await ofertasPublicas()).toEqual([]);
  });

  it('el día de salida ocupado y la otra cabaña ocupada no molestan', async () => {
    m.listar.mockResolvedValue([fila('rec1')]);
    m.mes.mockResolvedValue(ocupadas(['2027-01-14'], ['2027-01-12']));
    expect(await ofertasPublicas()).toHaveLength(1);
  });

  it('ignora filas a medio cargar y no rompe la portada si Airtable falla', async () => {
    m.listar.mockResolvedValue([{ id: 'rec1', fields: {} }, fila('rec2', { 'Check-out': undefined }), fila('rec3', { 'Cabaña': 'otra' })]);
    expect(await ofertasPublicas()).toEqual([]);
    m.listar.mockRejectedValue(new Error('Airtable 500'));
    expect(await ofertasPublicas()).toEqual([]);
  });

  it('mira los dos meses si la estadía cruza de mes', async () => {
    m.mes.mockResolvedValueOnce(ocupadas([])).mockResolvedValueOnce(ocupadas(['2027-02-01']));
    expect(await nochesOcupadas({ cabana: 'cabana1', desde: '2027-01-31', hasta: '2027-02-02' })).toEqual(['2027-02-01']);
    expect(m.mes.mock.calls).toEqual([[2027, 1], [2027, 2]]);
  });
});

it('la portada lee con caché: con "no-store" Next la deja fija sin ofertas', async () => {
  m.listar.mockResolvedValue([fila('rec1')]);
  await ofertasPublicas();
  const cache = { revalidate: 300, tags: ['ofertas'] };
  expect(m.listar).toHaveBeenCalledWith('tblOfertas', cache);
  expect(m.tarifas).toHaveBeenCalledWith(cache);
});

it('guarda los cinco campos en la tabla Ofertas', async () => {
  await guardarOferta({ cabana: 'cabana2', desde: '2027-01-19', hasta: '2027-01-22', descuento: 20, codigo: 'BALCON' });
  expect(m.crear).toHaveBeenCalledWith('tblOfertas', [
    { 'Código': 'BALCON', 'Cabaña': 'cabana2', 'Check-in': '2027-01-19', 'Check-out': '2027-01-22', 'Descuento (%)': 20 },
  ]);
});
