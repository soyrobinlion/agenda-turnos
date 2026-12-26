export const TIME_START_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
export const TIME_END_REGEX = /^(([01]\d|2[0-3]):[0-5]\d|24:00)$/;

const DAY_NAMES = [
  'domingo',
  'lunes',
  'martes',
  'miércoles',
  'jueves',
  'viernes',
  'sábado',
];
const MAX_INTERVALS_PER_DAY = 5;

export interface MinuteInterval {
  dayOfWeek: number;
  startMinute: number;
  endMinute: number;
}

// "09:30" -> 570
export function parseTime(time: string): number {
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
}

// 570 -> "09:30"
export function formatMinutes(total: number): string {
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

// Devuelve un mensaje de error en español, o null si los tramos son válidos.
export function findScheduleError(intervals: MinuteInterval[]): string | null {
  const byDay = new Map<number, MinuteInterval[]>();

  for (const interval of intervals) {
    const day = DAY_NAMES[interval.dayOfWeek] ?? String(interval.dayOfWeek);
    if (interval.endMinute <= interval.startMinute) {
      return `El ${day}: la hora de fin debe ser posterior a la de inicio`;
    }
    const list = byDay.get(interval.dayOfWeek) ?? [];
    list.push(interval);
    byDay.set(interval.dayOfWeek, list);
  }

  for (const [dayOfWeek, list] of byDay) {
    const day = DAY_NAMES[dayOfWeek] ?? String(dayOfWeek);
    if (list.length > MAX_INTERVALS_PER_DAY) {
      return `El ${day} tiene más de ${MAX_INTERVALS_PER_DAY} tramos`;
    }
    list.sort((a, b) => a.startMinute - b.startMinute);
    for (let index = 1; index < list.length; index++) {
      const previous = list[index - 1];
      const current = list[index];
      if (previous && current && current.startMinute < previous.endMinute) {
        return `El ${day}: los tramos se solapan`;
      }
    }
  }
  return null;
}
