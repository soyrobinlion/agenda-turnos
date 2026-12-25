const RESERVED_SLUGS = new Set([
  'admin',
  'api',
  'app',
  'auth',
  'login',
  'public',
  'register',
  'www',
]);

export function isReservedSlug(slug: string): boolean {
  return RESERVED_SLUGS.has(slug);
}

// "Peluquería Ñandú" -> "peluqueria-nandu"
export function slugify(text: string): string {
  const base = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '');
  return base === '' || RESERVED_SLUGS.has(base) ? 'negocio' : base;
}

export function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
    return true;
  } catch {
    return false;
  }
}

export interface SubscriptionSnapshot {
  status: string;
  trialEndsAt: Date | null;
  currentPeriodEnd: Date | null;
}

// ¿La membresía permite operar (recibir reservas y editar)? Calcula el
// vencimiento al momento de consultar, sin esperar a un trabajo programado.
export function subscriptionAllowsAccess(
  subscription: SubscriptionSnapshot | null,
  now: Date = new Date(),
): boolean {
  if (!subscription) return false;
  switch (subscription.status) {
    case 'TRIALING':
      return subscription.trialEndsAt !== null && subscription.trialEndsAt > now;
    case 'ACTIVE':
      return (
        subscription.currentPeriodEnd === null ||
        subscription.currentPeriodEnd > now
      );
    case 'PAYMENT_PROCESSING':
      return true;
    default:
      return false;
  }
}
