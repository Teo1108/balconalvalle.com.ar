import { afterEach, describe, expect, it, vi } from 'vitest';

// La config de cabañas se arma al cargar el módulo: se recarga con cada env.
async function cargar(env: Record<string, string>) {
  vi.resetModules();
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
  return import('./disponibilidad');
}

afterEach(() => vi.unstubAllEnvs());

describe('Cabaña 3 con iCal espejo', () => {
  it('sin iCal propio, muestra el de la Cabaña 2 y queda marcada como espejo', async () => {
    const { CABINS } = await cargar({ ICAL_CABANA2_GOOGLE: 'https://cal/c2', ICAL_CABANA3_GOOGLE: '' });
    const c3 = CABINS.find((c) => c.id === 'cabana3')!;
    expect(c3.feeds).toEqual(['https://cal/c2']);
    expect(c3.espejo).toBe(true);
  });

  it('el mismo link de la Cabaña 2 cargado como propio también es espejo', async () => {
    const { CABINS } = await cargar({ ICAL_CABANA2_GOOGLE: 'https://cal/c2', ICAL_CABANA3_GOOGLE: 'https://cal/c2' });
    expect(CABINS.find((c) => c.id === 'cabana3')!.espejo).toBe(true);
  });

  it('con iCal propio deja de ser espejo', async () => {
    const { CABINS } = await cargar({ ICAL_CABANA2_GOOGLE: 'https://cal/c2', ICAL_CABANA3_GOOGLE: 'https://cal/c3' });
    const c3 = CABINS.find((c) => c.id === 'cabana3')!;
    expect(c3.feeds).toEqual(['https://cal/c3']);
    expect(c3.espejo).toBe(false);
  });

  it('la sincronización no lee el espejo y no cancela reservas de la Cabaña 3', async () => {
    vi.resetModules();
    vi.stubEnv('ICAL_CABANA3_GOOGLE', '');
    const pedidos: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      pedidos.push(url);
      return new Response('BEGIN:VCALENDAR\nEND:VCALENDAR', { status: 200 });
    }));
    for (const k of ['ICAL_CABANA1_GOOGLE', 'ICAL_CABANA1_BOOKING', 'ICAL_CABANA2_GOOGLE', 'ICAL_CABANA2_BOOKING']) {
      vi.stubEnv(k, `https://cal/${k}`);
    }
    const { leerEventosCabanas } = await import('./facturacion/eventos');
    const { cabanasFallidas } = await leerEventosCabanas();
    expect(cabanasFallidas).toEqual(['cabana3']);
    expect(pedidos.filter((u) => u.includes('CABANA2_GOOGLE'))).toHaveLength(1); // solo para la Cabaña 2
    vi.unstubAllGlobals();
  });
});
