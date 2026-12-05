import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { actualizar, borrar, crear, listar } from './airtable';

type Llamada = { url: string; method: string; body?: { records: unknown[] } };

function stubFetch(respuestas: unknown[]): Llamada[] {
  const llamadas: Llamada[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      llamadas.push({ url, method: init?.method ?? 'GET', body: init?.body ? JSON.parse(String(init.body)) : undefined });
      return new Response(JSON.stringify(respuestas.shift() ?? { records: [] }), { status: 200 });
    }),
  );
  return llamadas;
}

beforeEach(() => vi.stubEnv('AIRTABLE_TOKEN', 'test-token'));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('cliente Airtable', () => {
  it('listar sigue el offset y une las páginas', async () => {
    const llamadas = stubFetch([
      { records: [{ id: 'rec1', fields: { a: 1 } }], offset: 'pag2' },
      { records: [{ id: 'rec2', fields: { a: 2 } }] },
    ]);
    const filas = await listar<{ a: number }>('tblX');
    expect(filas.map((f) => f.id)).toEqual(['rec1', 'rec2']);
    expect(llamadas[1].url).toContain('offset=pag2');
  });

  it('crear manda lotes de a 10', async () => {
    const llamadas = stubFetch([]);
    await crear('tblX', Array.from({ length: 23 }, (_, i) => ({ n: i })));
    expect(llamadas.map((l) => l.body!.records.length)).toEqual([10, 10, 3]);
    expect(llamadas.every((l) => l.method === 'POST')).toBe(true);
  });

  it('actualizar usa PATCH en lotes', async () => {
    const llamadas = stubFetch([]);
    await actualizar('tblX', Array.from({ length: 11 }, (_, i) => ({ id: `rec${i}`, fields: {} })));
    expect(llamadas.map((l) => [l.method, l.body!.records.length])).toEqual([['PATCH', 10], ['PATCH', 1]]);
  });

  it('borrar usa DELETE con los ids en la URL, en lotes de a 10', async () => {
    const llamadas = stubFetch([]);
    await borrar('tblX', Array.from({ length: 12 }, (_, i) => `rec${i}`));
    expect(llamadas.map((l) => l.method)).toEqual(['DELETE', 'DELETE']);
    expect(llamadas[0].url).toContain('records%5B%5D=rec0');
    expect(llamadas[1].url).toContain('records%5B%5D=rec11');
    expect(llamadas[1].url).not.toContain('rec9');
  });

  it('falla si no hay token', async () => {
    vi.stubEnv('AIRTABLE_TOKEN', '');
    stubFetch([]);
    await expect(listar('tblX')).rejects.toThrow(/AIRTABLE_TOKEN/);
  });

  it('un error de Airtable se propaga', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"error":"NOT_FOUND"}', { status: 404 })));
    await expect(listar('tblX')).rejects.toThrow(/404/);
  });
});
