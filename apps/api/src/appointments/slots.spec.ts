import { generateSlots, localDateOf, type Slot, type SlotInput } from './slots';

const base: SlotInput = {
  timeZone: 'America/Bogota', // UTC-5, sin horario de verano
  date: '2027-01-05', // martes
  intervals: [{ dayOfWeek: 2, startMinute: 540, endMinute: 780 }], // 09:00 a 13:00
  durationMinutes: 60,
  slotIntervalMinutes: 30,
  busy: [],
  now: new Date('2026-12-01T00:00:00Z'),
  minNoticeMinutes: 0,
  maxAdvanceDays: 365,
};

const starts = (slots: Slot[]): string[] =>
  slots.map((slot) => slot.start.toISOString());

describe('generateSlots', () => {
  it('genera horarios dentro del tramo y los convierte de hora local a UTC', () => {
    const slots = generateSlots(base);
    expect(slots).toHaveLength(7);
    expect(slots[0]?.start.toISOString()).toBe('2027-01-05T14:00:00.000Z');
    expect(slots[6]?.start.toISOString()).toBe('2027-01-05T17:00:00.000Z');
    expect(slots[6]?.end.toISOString()).toBe('2027-01-05T18:00:00.000Z');
  });

  it('quita los horarios que se cruzan con un turno o bloqueo', () => {
    const slots = generateSlots({
      ...base,
      busy: [
        {
          start: new Date('2027-01-05T15:00:00Z'),
          end: new Date('2027-01-05T16:00:00Z'),
        },
      ],
    });
    expect(starts(slots)).toEqual([
      '2027-01-05T14:00:00.000Z',
      '2027-01-05T16:00:00.000Z',
      '2027-01-05T16:30:00.000Z',
      '2027-01-05T17:00:00.000Z',
    ]);
  });

  it('respeta la antelación mínima', () => {
    const slots = generateSlots({
      ...base,
      now: new Date('2027-01-05T14:30:00Z'), // 09:30 hora local
      minNoticeMinutes: 60,
    });
    expect(starts(slots)).toEqual([
      '2027-01-05T15:30:00.000Z',
      '2027-01-05T16:00:00.000Z',
      '2027-01-05T16:30:00.000Z',
      '2027-01-05T17:00:00.000Z',
    ]);
  });

  it('no devuelve nada en un día sin horario de trabajo', () => {
    expect(generateSlots({ ...base, date: '2027-01-06' })).toEqual([]);
  });

  it('interpreta el domingo como el día 0', () => {
    const slots = generateSlots({
      ...base,
      date: '2027-01-03', // domingo
      intervals: [{ dayOfWeek: 0, startMinute: 540, endMinute: 600 }],
      durationMinutes: 30,
    });
    expect(slots).toHaveLength(2);
  });

  it('rechaza una fecha inexistente', () => {
    expect(generateSlots({ ...base, date: '2027-02-30' })).toEqual([]);
  });

  it('no ofrece fechas más allá del máximo de días de reserva', () => {
    const slots = generateSlots({
      ...base,
      now: new Date('2026-12-26T00:00:00Z'),
      maxAdvanceDays: 7,
    });
    expect(slots).toEqual([]);
  });
});

describe('localDateOf', () => {
  it('devuelve la fecha local del negocio, no la de UTC', () => {
    expect(localDateOf(new Date('2027-01-06T03:00:00Z'), 'America/Bogota')).toBe(
      '2027-01-05',
    );
  });
});
