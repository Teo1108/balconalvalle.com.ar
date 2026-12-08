/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, expect, it } from 'vitest';
import { manejarMensaje, type Datos } from './servidor';
import type { FilaReserva } from '@/lib/facturacion/sync';

const T = [
  { temporada: 'Alta', meses: [1, 2, 7, 8], precioNoche: 99900 },
  { temporada: 'Media', meses: [12, 3, 9], precioNoche: 79900 },
  { temporada: 'Baja', meses: [4, 5, 6, 10, 11], precioNoche: 69900 },
];
const reserva = (p: Partial<FilaReserva>): FilaReserva => ({
  uid: 'u', cabana: 'cabana1', origen: 'Google', huesped: 'Pablo', checkIn: '2027-03-10', checkOut: '2027-03-13',
  noches: 3, precio: 239700, estado: 'Futura', ...p,
});
const datos: Datos = {
  hoy: '2027-03-11',
  tarifas: T,
  reservas: [
    reserva({ uid: 'a', montoArs: 200000 }),
    reserva({ uid: 'b', cabana: 'cabana2', huesped: 'Ana', checkIn: '2027-03-20', checkOut: '2027-03-22', noches: 2, precio: 159800, montoUsd: 120 }),
  ],
  preReservas: [],
  recibos: [],
  registroPreReservas: [],
  gastos: [{ fecha: '2027-03-05', concepto: 'limpieza', categoria: 'Limpieza', cabana: 'Ambas', monto: 10000 }],
};
const cargar = async () => datos;
const llamar = (method: string, params?: Record<string, unknown>, id: number | null = 1) =>
  manejarMensaje({ jsonrpc: '2.0', ...(id !== null ? { id } : {}), method, ...(params ? { params } : {}) }, cargar);
const resultado = (r: unknown) => JSON.parse((r as { result: { content: Array<{ text: string }> } }).result.content[0].text);

describe('protocolo MCP', () => {
  it('initialize responde versión, capacidades e identidad', async () => {
    const r = (await llamar('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } })) as any;
    expect(r.id).toBe(1);
    expect(r.result.protocolVersion).toBe('2025-06-18');
    expect(r.result.capabilities.tools).toBeDefined();
    expect(r.result.serverInfo.name).toBe('balcon-al-valle');
  });

  it('con una versión desconocida responde la más nueva que soporta', async () => {
    const r = (await llamar('initialize', { protocolVersion: '1999-01-01' })) as any;
    expect(r.result.protocolVersion).toBe('2025-06-18');
  });

  it('las notificaciones no tienen respuesta', async () => {
    expect(await llamar('notifications/initialized', undefined, null)).toBeNull();
  });

  it('ping responde vacío', async () => {
    expect(((await llamar('ping')) as any).result).toEqual({});
  });

  it('un método desconocido da error -32601', async () => {
    expect(((await llamar('recursos/raros')) as any).error.code).toBe(-32601);
  });

  it('tools/list publica las 6 herramientas, todas de solo lectura', async () => {
    const tools = ((await llamar('tools/list')) as any).result.tools;
    expect(tools.map((t: any) => t.name)).toEqual(['facturacion', 'ocupacion', 'reservas', 'origen', 'gastos', 'comparacion_anual']);
    expect(tools.every((t: any) => t.annotations.readOnlyHint === true && t.inputSchema.type === 'object')).toBe(true);
  });

  it('una herramienta desconocida da error -32602', async () => {
    expect(((await llamar('tools/call', { name: 'borrar_todo', arguments: {} })) as any).error.code).toBe(-32602);
  });
});

describe('herramientas', () => {
  it('facturacion devuelve totales del período', async () => {
    const r = resultado(await llamar('tools/call', { name: 'facturacion', arguments: { desde: '2027-03-01', hasta: '2027-03-31' } }));
    // Ana tiene Monto (USD) y no pesos: cuenta en dólares con el monto real.
    expect(r.totales).toEqual({ realizado: 79900, aprox: 159800, cobrado: 0, saldoPendiente: 0, realizadoUsd: 0, aproxUsd: 120, cobradoUsd: 0, saldoPendienteUsd: 120 });
  });

  it('facturacion filtra por cabaña', async () => {
    const r = resultado(await llamar('tools/call', { name: 'facturacion', arguments: { desde: '2027-03-01', hasta: '2027-03-31', cabana: 'cabana2' } }));
    expect(r.totales).toMatchObject({ realizado: 0, aprox: 0, realizadoUsd: 0, aproxUsd: 120 });
  });

  it('reservas lista huésped, fechas y montos reales', async () => {
    const r = resultado(await llamar('tools/call', { name: 'reservas', arguments: { desde: '2027-03-01', hasta: '2027-03-31' } }));
    expect(r.reservas).toHaveLength(2);
    expect(r.reservas[0]).toMatchObject({ huesped: 'Pablo', checkIn: '2027-03-10', montoArs: 200000 });
    expect(r.reservas[1]).toMatchObject({ huesped: 'Ana', montoUsd: 120 });
  });

  it('gastos resta los gastos del período', async () => {
    const r = resultado(await llamar('tools/call', { name: 'gastos', arguments: { desde: '2027-03-01', hasta: '2027-03-31' } }));
    expect(r.gastos).toBe(10000);
  });

  it('ocupacion calcula el % del período', async () => {
    const r = resultado(await llamar('tools/call', { name: 'ocupacion', arguments: { desde: '2027-03-01', hasta: '2027-03-31', cabana: 'cabana1' } }));
    expect(r.total).toBe(9.7);
  });

  it('fechas inválidas devuelven un error legible, no una excepción', async () => {
    const r = (await llamar('tools/call', { name: 'facturacion', arguments: { desde: 'ayer', hasta: '2027-03-31' } })) as any;
    expect(r.result.isError).toBe(true);
    expect(r.result.content[0].text).toMatch(/AAAA-MM-DD/);
  });

  it('sin fechas usa el mes actual', async () => {
    const r = resultado(await llamar('tools/call', { name: 'facturacion', arguments: {} }));
    expect([r.desde, r.hasta]).toEqual(['2027-03-01', '2027-03-31']);
  });
});
