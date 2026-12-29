import {
  dueTrialNotices,
  duePurgeWarnings,
  purgeDateFrom,
} from './membership.rules';

const DAY = 86_400_000;
const TZ = 'America/Bogota'; // UTC-5

describe('dueTrialNotices', () => {
  // La prueba termina a las 15:00 hora local de Bogotá. El último día empieza a
  // contar a las 8:00 locales, que son las 13:00 UTC.
  const endsAt = new Date('2027-01-08T20:00:00Z');

  it('no avisa si faltan más de 2 días', () => {
    expect(dueTrialNotices(new Date('2027-01-06T19:00:00Z'), endsAt, TZ)).toEqual(
      [],
    );
  });

  it('avisa cuando faltan 2 días', () => {
    expect(dueTrialNotices(new Date('2027-01-06T20:00:00Z'), endsAt, TZ)).toEqual(
      ['TWO_DAYS'],
    );
  });

  it('antes de las 8:00 del último día no avisa del último día', () => {
    expect(dueTrialNotices(new Date('2027-01-08T12:59:00Z'), endsAt, TZ)).toEqual(
      ['TWO_DAYS'],
    );
  });

  it('a las 8:00 del último día avisa del último día', () => {
    expect(dueTrialNotices(new Date('2027-01-08T13:00:00Z'), endsAt, TZ)).toContain(
      'LAST_DAY',
    );
  });

  it('no avisa si la prueba ya terminó', () => {
    expect(dueTrialNotices(endsAt, endsAt, TZ)).toEqual([]);
  });

  it('si la prueba termina antes de las 8:00, no hay aviso del último día', () => {
    const early = new Date('2027-01-08T11:00:00Z'); // 06:00 hora local
    expect(dueTrialNotices(new Date('2027-01-08T10:00:00Z'), early, TZ)).toEqual([
      'TWO_DAYS',
    ]);
  });
});

describe('duePurgeWarnings', () => {
  const purgeAt = new Date('2027-04-01T00:00:00Z');
  const before = (days: number) => new Date(purgeAt.getTime() - days * DAY);

  it('no avisa con más de 30 días de margen', () => {
    expect(duePurgeWarnings(before(31), purgeAt)).toEqual([]);
  });

  it('avisa a los 30 días', () => {
    expect(duePurgeWarnings(before(30), purgeAt)).toEqual(['THIRTY_DAYS']);
  });

  it('a los 7 días corresponden los dos avisos', () => {
    expect(duePurgeWarnings(before(7), purgeAt)).toEqual([
      'THIRTY_DAYS',
      'SEVEN_DAYS',
    ]);
  });

  it('no avisa cuando la fecha ya pasó', () => {
    expect(duePurgeWarnings(purgeAt, purgeAt)).toEqual([]);
  });
});

describe('purgeDateFrom', () => {
  it('suma 90 días a la fecha de vencimiento', () => {
    expect(purgeDateFrom(new Date('2027-01-01T00:00:00Z')).toISOString()).toBe(
      '2027-04-01T00:00:00.000Z',
    );
  });
});
