import { afterEach, describe, expect, it, vi } from 'vitest';
import { LIMITES_LOGIN } from './admin-auth';
import { olvidarIntentos, rateLimit } from './rate-limit';

const intentar = async (clave: string) => (await rateLimit(clave, LIMITES_LOGIN)).ok;

describe('límite de intentos del login', () => {
  afterEach(() => vi.useRealTimers());

  it('deja 5 intentos por día, aunque lleguen en paralelo', async () => {
    const r = await Promise.all(Array.from({ length: 20 }, () => intentar('login:a')));
    expect(r.filter(Boolean)).toHaveLength(5);
  });

  it('sigue bloqueado horas después y se libera a las 24 h', async () => {
    vi.useFakeTimers();
    for (let i = 0; i < 5; i++) await intentar('login:b');
    vi.advanceTimersByTime(23 * 60 * 60 * 1000);
    expect(await intentar('login:b')).toBe(false);
    vi.advanceTimersByTime(60 * 60 * 1000 + 1);
    expect(await intentar('login:b')).toBe(true);
  });

  it('un ingreso correcto pone en cero solo la cuenta de esa IP', async () => {
    for (let i = 0; i < 5; i++) { await intentar('login:c'); await intentar('login:d'); }
    await olvidarIntentos('login:c', LIMITES_LOGIN);
    expect(await intentar('login:c')).toBe(true);
    expect(await intentar('login:d')).toBe(false);
  });
});
