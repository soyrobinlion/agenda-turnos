// Si el servidor estuvo caído, un turno que entró en la ventana hasta hace 30
// minutos todavía recibe su recordatorio.
export const REMINDER_CATCH_UP_MINUTES = 30;

export interface ReminderWindow {
  startsAfter: Date; // el turno empieza después de este instante...
  startsUntil: Date; // ...y hasta este
  createdBefore: Date; // y se reservó antes de este instante
}

export function reminderWindow(now: Date, hoursBefore: number): ReminderWindow {
  const until = now.getTime() + hoursBefore * 3_600_000;
  return {
    startsAfter: new Date(until - REMINDER_CATCH_UP_MINUTES * 60_000),
    startsUntil: new Date(until),
    createdBefore: new Date(now.getTime() - REMINDER_CATCH_UP_MINUTES * 60_000),
  };
}

// Horas de anticipación: entero entre 1 y 168; si no es válido, usa el valor por
// defecto.
export function parseReminderHours(value: unknown, fallback = 24): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 1 && parsed <= 168
    ? parsed
    : fallback;
}
