import { describe, expect, it } from 'vitest';
import { fechaAR } from './fecha';

describe('fechaAR', () => {
  it('día: dd/mm/aaaa', () => expect(fechaAR('2026-12-07')).toBe('07/12/2026'));
  it('fecha con hora: solo el día', () => expect(fechaAR('2026-12-07T10:00')).toBe('07/12/2026'));
  it('mes: mm/aaaa', () => expect(fechaAR('2026-12')).toBe('12/2026'));
  it('vacío o desconocido queda igual', () => {
    expect(fechaAR('')).toBe('');
    expect(fechaAR(undefined)).toBe('');
    expect(fechaAR('Ene')).toBe('Ene');
  });
});
