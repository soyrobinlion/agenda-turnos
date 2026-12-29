import { DateTime } from 'luxon';
import {
  formatWhen,
  type MessageText,
} from '../notifications/notification.messages';

export interface MembershipFacts {
  businessName: string;
  timeZone: string;
  trialEndsAt: Date | null;
  purgeAt: Date | null;
}

// "1 de abril de 2027"
function dateOnly(date: Date | null, timeZone: string): string {
  if (!date) return 'la fecha indicada';
  return DateTime.fromJSDate(date, { zone: timeZone })
    .setLocale('es')
    .toFormat("d 'de' LLLL 'de' yyyy");
}

function clock(date: Date | null, timeZone: string): string {
  if (!date) return 'la hora indicada';
  return DateTime.fromJSDate(date, { zone: timeZone })
    .setLocale('es')
    .toFormat('h:mm a');
}

export function trialEndingInTwoDays(facts: MembershipFacts): MessageText {
  const when = facts.trialEndsAt
    ? formatWhen(facts.trialEndsAt, facts.timeZone)
    : 'pronto';
  return {
    title: 'Tu prueba gratis termina pronto',
    body: `La prueba de ${facts.businessName} termina el ${when}. Después no podrás recibir reservas ni hacer cambios hasta activar tu plan.`,
  };
}

export function trialEndingToday(facts: MembershipFacts): MessageText {
  return {
    title: 'Tu prueba gratis termina hoy',
    body: `La prueba de ${facts.businessName} termina hoy a las ${clock(facts.trialEndsAt, facts.timeZone)}. Activa tu plan para seguir recibiendo reservas.`,
  };
}

export function membershipExpired(facts: MembershipFacts): MessageText {
  return {
    title: 'Tu membresía venció',
    body: `${facts.businessName} ya no recibe reservas y está en modo solo lectura. Conservamos tus datos 90 días: activa tu plan antes del ${dateOnly(facts.purgeAt, facts.timeZone)} para recuperarlo todo.`,
  };
}

export function purgeWarning(
  facts: MembershipFacts,
  days: 30 | 7,
): MessageText {
  return {
    title: `Tus datos se eliminarán en ${days} días`,
    body: `Si no activas tu plan antes del ${dateOnly(facts.purgeAt, facts.timeZone)}, eliminaremos los datos de ${facts.businessName} (servicios, horarios, turnos y clientes).`,
  };
}

export function dataPurged(facts: MembershipFacts): MessageText {
  return {
    title: 'Los datos de tu negocio se eliminaron',
    body: `Pasaron 90 días desde el vencimiento de la membresía de ${facts.businessName}, así que eliminamos sus datos. Puedes crear un negocio nuevo cuando quieras.`,
  };
}
