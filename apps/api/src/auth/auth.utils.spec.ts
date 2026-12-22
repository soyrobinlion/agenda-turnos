import { asBoolean, generateToken, sha256 } from './auth.utils';

describe('auth.utils', () => {
  it('sha256 coincide con el vector de prueba conocido', () => {
    expect(sha256('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });

  it('generateToken crea valores únicos y seguros para URL', () => {
    const a = generateToken();
    const b = generateToken();
    expect(a).not.toBe(b);
    expect(a).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(a.length).toBeGreaterThanOrEqual(43);
  });

  it('asBoolean interpreta texto, booleanos y valores por defecto', () => {
    expect(asBoolean('true', false)).toBe(true);
    expect(asBoolean(false, true)).toBe(false);
    expect(asBoolean(undefined, true)).toBe(true);
    expect(asBoolean('otro', false)).toBe(false);
  });
});
