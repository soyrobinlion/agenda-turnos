import {
  isReservedSlug,
  isValidTimeZone,
  slugify,
  subscriptionAllowsAccess,
} from './business.utils';

const DAY = 86_400_000;

describe('slugify', () => {
  it('quita tildes, símbolos y espacios sobrantes', () => {
    expect(slugify('  Peluquería "Ñandú" & Co. ')).toBe('peluqueria-nandu-co');
  });

  it('usa un nombre por defecto si queda vacío o es una palabra reservada', () => {
    expect(slugify('¡¡¡')).toBe('negocio');
    expect(slugify('Admin')).toBe('negocio');
  });

  it('limita la longitud a 40 caracteres y no termina en guion', () => {
    expect(slugify(`${'a'.repeat(39)} b`)).toBe('a'.repeat(39));
  });

  it('detecta palabras reservadas', () => {
    expect(isReservedSlug('api')).toBe(true);
    expect(isReservedSlug('mi-negocio')).toBe(false);
  });
});

describe('isValidTimeZone', () => {
  it('acepta zonas IANA válidas y rechaza las inventadas', () => {
    expect(isValidTimeZone('America/Bogota')).toBe(true);
    expect(isValidTimeZone('Marte/Olimpo')).toBe(false);
  });
});

describe('subscriptionAllowsAccess', () => {
  const future = new Date(Date.now() + DAY);
  const past = new Date(Date.now() - DAY);

  it('sin membresía no hay acceso', () => {
    expect(subscriptionAllowsAccess(null)).toBe(false);
  });

  it('la prueba da acceso hasta que vence', () => {
    expect(
      subscriptionAllowsAccess({
        status: 'TRIALING',
        trialEndsAt: future,
        currentPeriodEnd: null,
      }),
    ).toBe(true);
    expect(
      subscriptionAllowsAccess({
        status: 'TRIALING',
        trialEndsAt: past,
        currentPeriodEnd: null,
      }),
    ).toBe(false);
  });

  it('una membresía activa da acceso hasta el fin del periodo', () => {
    expect(
      subscriptionAllowsAccess({
        status: 'ACTIVE',
        trialEndsAt: null,
        currentPeriodEnd: future,
      }),
    ).toBe(true);
    expect(
      subscriptionAllowsAccess({
        status: 'ACTIVE',
        trialEndsAt: null,
        currentPeriodEnd: past,
      }),
    ).toBe(false);
  });

  it('pago en proceso mantiene el acceso y vencida no', () => {
    const base = { trialEndsAt: null, currentPeriodEnd: null };
    expect(
      subscriptionAllowsAccess({ status: 'PAYMENT_PROCESSING', ...base }),
    ).toBe(true);
    expect(subscriptionAllowsAccess({ status: 'EXPIRED', ...base })).toBe(false);
  });
});
