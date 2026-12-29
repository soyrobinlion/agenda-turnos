import { DateTime } from 'luxon';

export const PURGE_AFTER_DAYS = 90;
export const PAYMENT_PROCESSING_MAX_HOURS = 48;

const DAY = 86_400_000;

export type TrialNotice = 'TWO_DAYS' | 'LAST_DAY';
export type PurgeWarning = 'THIRTY_DAYS' | 'SEVEN_DAYS';

// Fecha en que se eliminan los datos de un negocio vencido.
export function purgeDateFrom(expiredAt: Date): Date {
  return new Date(expiredAt.getTime() + PURGE_AFTER_DAYS * DAY);
}

// Avisos de fin de prueba que ya corresponde enviar:
// - TWO_DAYS: faltan 2 días o menos.
// - LAST_DAY: ya son las 8:00 (hora del negocio) del día en que termina la prueba.
//   Si la prueba termina antes de las 8:00, este aviso no existe.
export function dueTrialNotices(
  now: Date,
  trialEndsAt: Date,
  timeZone: string,
): TrialNotice[] {
  const msLeft = trialEndsAt.getTime() - now.getTime();
  if (msLeft <= 0) return [];

  const due: TrialNotice[] = [];
  if (msLeft <= 2 * DAY) due.push('TWO_DAYS');

  const lastDayMorning = DateTime.fromJSDate(trialEndsAt, { zone: timeZone })
    .startOf('day')
    .set({ hour: 8 })
    .toMillis();
  if (lastDayMorning < trialEndsAt.getTime() && now.getTime() >= lastDayMorning) {
    due.push('LAST_DAY');
  }
  return due;
}

// Avisos de eliminación de datos que ya corresponde enviar (30 y 7 días antes).
export function duePurgeWarnings(now: Date, purgeAt: Date): PurgeWarning[] {
  const msLeft = purgeAt.getTime() - now.getTime();
  if (msLeft <= 0) return [];

  const due: PurgeWarning[] = [];
  if (msLeft <= 30 * DAY) due.push('THIRTY_DAYS');
  if (msLeft <= 7 * DAY) due.push('SEVEN_DAYS');
  return due;
}
