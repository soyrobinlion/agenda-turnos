import { PasswordService } from './password.service';

describe('PasswordService', () => {
  const service = new PasswordService();

  it('genera un hash argon2id y lo verifica', async () => {
    const hash = await service.hash('Clave-segura-123');
    expect(hash).not.toBe('Clave-segura-123');
    expect(hash.startsWith('$argon2id$')).toBe(true);
    await expect(service.verify(hash, 'Clave-segura-123')).resolves.toBe(true);
    await expect(service.verify(hash, 'otra-clave')).resolves.toBe(false);
  });

  it('devuelve false si el hash guardado no es válido', async () => {
    await expect(service.verify('no-es-un-hash', 'x')).resolves.toBe(false);
  });

  it('verifyDummy termina sin errores', async () => {
    await expect(service.verifyDummy('x')).resolves.toBeUndefined();
  });
});
