import {
  parseReminderHours,
  REMINDER_CATCH_UP_MINUTES,
  reminderWindow,
} from './reminder-window';

describe('reminderWindow', () => {
  it('calcula la ventana de captura alrededor de las horas de anticipación', () => {
    const now = new Date('2027-01-04T14:00:00Z');
    const window = reminderWindow(now, 24);
    expect(window.startsUntil.toISOString()).toBe('2027-01-05T14:00:00.000Z');
    expect(window.startsAfter.toISOString()).toBe('2027-01-05T13:30:00.000Z');
    expect(window.createdBefore.toISOString()).toBe('2027-01-04T13:30:00.000Z');
    expect(REMINDER_CATCH_UP_MINUTES).toBe(30);
  });
});

describe('parseReminderHours', () => {
  it('acepta enteros entre 1 y 168, también como texto', () => {
    expect(parseReminderHours(12)).toBe(12);
    expect(parseReminderHours('48')).toBe(48);
    expect(parseReminderHours(168)).toBe(168);
  });

  it('usa el valor por defecto si el dato no es válido', () => {
    expect(parseReminderHours(undefined)).toBe(24);
    expect(parseReminderHours('abc')).toBe(24);
    expect(parseReminderHours(0)).toBe(24);
    expect(parseReminderHours(200)).toBe(24);
    expect(parseReminderHours(1.5)).toBe(24);
  });
});
