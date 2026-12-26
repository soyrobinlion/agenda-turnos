import { DateTime } from 'luxon';

export interface WorkingInterval {
  dayOfWeek: number; // 0 = domingo ... 6 = sábado
  startMinute: number; // minutos desde 00:00, hora local del negocio
  endMinute: number;
}

export interface BusyRange {
  start: Date;
  end: Date;
}

export interface Slot {
  start: Date;
  end: Date;
}

export interface SlotInput {
  timeZone: string;
  date: string; // AAAA-MM-DD, en la zona horaria del negocio
  intervals: WorkingInterval[];
  durationMinutes: number;
  slotIntervalMinutes: number;
  busy: BusyRange[]; // bloqueos y turnos activos
  now: Date;
  minNoticeMinutes: number;
  maxAdvanceDays: number;
}

// Horarios de inicio posibles para un servicio en una fecha local del negocio.
export function generateSlots(input: SlotInput): Slot[] {
  const dayStart = DateTime.fromISO(input.date, {
    zone: input.timeZone,
  }).startOf('day');
  if (!dayStart.isValid) return [];

  const dayEnd = dayStart.plus({ days: 1 });
  const dayOfWeek = dayStart.weekday % 7; // lunes = 1 ... domingo = 7 -> 0
  const toInstant = (minute: number): number =>
    minute >= 1440
      ? dayEnd.toMillis()
      : dayStart
          .set({ hour: Math.floor(minute / 60), minute: minute % 60 })
          .toMillis();

  const earliest = input.now.getTime() + input.minNoticeMinutes * 60_000;
  const latest = input.now.getTime() + input.maxAdvanceDays * 86_400_000;
  const duration = input.durationMinutes * 60_000;
  const step = Math.max(5, input.slotIntervalMinutes);

  const slots: Slot[] = [];
  for (const interval of input.intervals) {
    if (interval.dayOfWeek !== dayOfWeek) continue;
    const intervalEnd = toInstant(interval.endMinute);

    for (
      let minute = interval.startMinute;
      minute < interval.endMinute;
      minute += step
    ) {
      const start = toInstant(minute);
      const end = start + duration;
      if (end > intervalEnd) break;
      if (start < earliest || start > latest) continue;
      const overlapsBusy = input.busy.some(
        (range) => start < range.end.getTime() && end > range.start.getTime(),
      );
      if (overlapsBusy) continue;
      slots.push({ start: new Date(start), end: new Date(end) });
    }
  }
  return slots.sort((a, b) => a.start.getTime() - b.start.getTime());
}

// Fecha local (AAAA-MM-DD) de un instante en la zona horaria del negocio.
export function localDateOf(date: Date, timeZone: string): string {
  return DateTime.fromJSDate(date, { zone: timeZone }).toISODate() ?? '';
}
