import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { claveCorrecta, crearSesion, sesionValida } from './admin-auth';

beforeEach(() => {
  vi.stubEnv('ADMIN_SESSION_SECRET', 'secreto-de-prueba-con-largo-suficiente-123456');
  vi.stubEnv('ADMIN_PASSWORD', 'clave-buena');
});
afterEach(() => vi.unstubAllEnvs());

describe('sesión de /admin', () => {
  it('un token recién creado es válido', async () => {
    expect(await sesionValida(await crearSesion())).toBe(true);
  });

  it('un token firmado con otro secreto no es válido', async () => {
    const token = await crearSesion();
    vi.stubEnv('ADMIN_SESSION_SECRET', 'otro-secreto-distinto-con-largo-suficiente-999');
    expect(await sesionValida(token)).toBe(false);
  });

  it('sin token no es válido', async () => {
    expect(await sesionValida(undefined)).toBe(false);
  });

  it('un token basura no es válido', async () => {
    expect(await sesionValida('basura')).toBe(false);
  });

  it('sin secreto configurado nunca es válido', async () => {
    const token = await crearSesion();
    vi.stubEnv('ADMIN_SESSION_SECRET', '');
    expect(await sesionValida(token)).toBe(false);
  });
});

describe('contraseña', () => {
  it('acepta la clave correcta', () => {
    expect(claveCorrecta('clave-buena')).toBe(true);
  });

  it('rechaza una clave incorrecta', () => {
    expect(claveCorrecta('clave-mala')).toBe(false);
  });

  it('rechaza todo si no hay ADMIN_PASSWORD', () => {
    vi.stubEnv('ADMIN_PASSWORD', '');
    expect(claveCorrecta('')).toBe(false);
  });
});

describe('secreto de sesión corto', () => {
  it('un secreto de menos de 32 caracteres no sirve', async () => {
    vi.stubEnv('ADMIN_SESSION_SECRET', 'corto');
    await expect(crearSesion()).rejects.toThrow(/ADMIN_SESSION_SECRET/);
  });
});
