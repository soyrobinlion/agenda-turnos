import { DateTime } from 'luxon';

export interface AppointmentFacts {
  serviceName: string;
  startsAt: Date;
  timeZone: string;
  businessName: string;
  clientName: string;
  reason?: string | null;
}

export interface MessageText {
  title: string;
  body: string;
}

// "martes 5 de enero a las 9:00 a. m." en la zona horaria del negocio.
export function formatWhen(date: Date, timeZone: string): string {
  return DateTime.fromJSDate(date, { zone: timeZone })
    .setLocale('es')
    .toFormat("cccc d 'de' LLLL 'a las' h:mm a");
}

const withReason = (reason?: string | null): string =>
  reason ? ` Motivo: ${reason}` : '';

export function bookedForClient(facts: AppointmentFacts): MessageText {
  return {
    title: 'Turno confirmado',
    body: `${facts.serviceName} en ${facts.businessName}: ${formatWhen(facts.startsAt, facts.timeZone)}.`,
  };
}

export function bookedForOwner(facts: AppointmentFacts): MessageText {
  return {
    title: 'Nueva reserva',
    body: `${facts.clientName} reservó ${facts.serviceName}: ${formatWhen(facts.startsAt, facts.timeZone)}.`,
  };
}

// El dueño canceló: se avisa al cliente.
export function cancelledForClient(facts: AppointmentFacts): MessageText {
  return {
    title: 'Turno cancelado',
    body: `${facts.businessName} canceló tu turno de ${facts.serviceName} (${formatWhen(facts.startsAt, facts.timeZone)}).${withReason(facts.reason)}`,
  };
}

// El cliente canceló: se avisa al dueño.
export function cancelledForOwner(facts: AppointmentFacts): MessageText {
  return {
    title: 'Turno cancelado',
    body: `${facts.clientName} canceló ${facts.serviceName} (${formatWhen(facts.startsAt, facts.timeZone)}).${withReason(facts.reason)}`,
  };
}

export function reminderForClient(facts: AppointmentFacts): MessageText {
  return {
    title: 'Recordatorio de turno',
    body: `Te recordamos tu turno de ${facts.serviceName} en ${facts.businessName}: ${formatWhen(facts.startsAt, facts.timeZone)}.`,
  };
}
