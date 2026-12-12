import { describe, expect, it } from 'vitest';
import { debeAvisar, quitarClave, textoAviso } from './aviso-ellie';

describe('quitarClave', () => {
  it('saca la clave del principio y marca prueba', () => {
    expect(quitarClave('#prueba hola, precio enero?')).toEqual({ texto: 'hola, precio enero?', esPrueba: true });
  });
  it('acepta mayúsculas y espacios antes', () => {
    expect(quitarClave('  #PRUEBA hola')).toEqual({ texto: 'hola', esPrueba: true });
  });
  it('sin clave deja el mensaje igual', () => {
    expect(quitarClave('hola #prueba')).toEqual({ texto: 'hola #prueba', esPrueba: false });
  });
});

describe('debeAvisar', () => {
  it('avisa solo en el primer mensaje de un huésped', () => {
    expect(debeAvisar({ primerMensaje: true, esPrueba: false, esDueno: false })).toBe(true);
    expect(debeAvisar({ primerMensaje: false, esPrueba: false, esDueno: false })).toBe(false);
  });
  it('no avisa con clave ni con sesión del admin', () => {
    expect(debeAvisar({ primerMensaje: true, esPrueba: true, esDueno: false })).toBe(false);
    expect(debeAvisar({ primerMensaje: true, esPrueba: false, esDueno: true })).toBe(false);
  });
});

describe('textoAviso', () => {
  it('corta mensajes largos', () => {
    expect(textoAviso('a'.repeat(400)).length).toBeLessThan(360);
  });
});
