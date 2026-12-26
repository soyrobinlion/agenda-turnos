import {
  findScheduleError,
  formatMinutes,
  parseTime,
  TIME_END_REGEX,
  TIME_START_REGEX,
} from './schedule.utils';

const interval = (
  dayOfWeek: number,
  startMinute: number,
  endMinute: number,
) => ({ dayOfWeek, startMinute, endMinute });

describe('parseTime y formatMinutes', () => {
  it('convierten horas a minutos y de vuelta', () => {
    expect(parseTime('00:00')).toBe(0);
    expect(parseTime('09:30')).toBe(570);
    expect(parseTime('24:00')).toBe(1440);
    expect(formatMinutes(570)).toBe('09:30');
    expect(formatMinutes(1440)).toBe('24:00');
  });

  it('el formato de hora admite 24:00 solo como fin de día', () => {
    expect(TIME_START_REGEX.test('23:59')).toBe(true);
    expect(TIME_START_REGEX.test('24:00')).toBe(false);
    expect(TIME_END_REGEX.test('24:00')).toBe(true);
    expect(TIME_END_REGEX.test('25:00')).toBe(false);
    expect(TIME_START_REGEX.test('9:30')).toBe(false);
  });
});

describe('findScheduleError', () => {
  it('acepta tramos válidos, incluso partidos en el mismo día', () => {
    expect(
      findScheduleError([
        interval(1, 540, 780),
        interval(1, 840, 1080),
        interval(2, 540, 1080),
      ]),
    ).toBeNull();
  });

  it('acepta tramos que se tocan sin solaparse', () => {
    expect(
      findScheduleError([interval(1, 540, 780), interval(1, 780, 900)]),
    ).toBeNull();
  });

  it('rechaza un fin igual o anterior al inicio', () => {
    expect(findScheduleError([interval(1, 600, 600)])).toContain('posterior');
  });

  it('rechaza tramos solapados', () => {
    expect(
      findScheduleError([interval(1, 540, 780), interval(1, 720, 900)]),
    ).toContain('solapan');
  });

  it('rechaza más de 5 tramos en un día', () => {
    const many = [0, 1, 2, 3, 4, 5].map((index) =>
      interval(3, index * 120, index * 120 + 60),
    );
    expect(findScheduleError(many)).toContain('más de 5');
  });
});
