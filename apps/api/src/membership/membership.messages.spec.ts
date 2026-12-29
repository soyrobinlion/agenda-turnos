import {
  dataPurged,
  membershipExpired,
  type MembershipFacts,
  purgeWarning,
  trialEndingInTwoDays,
  trialEndingToday,
} from './membership.messages';

const facts: MembershipFacts = {
  businessName: 'Barbería Prueba',
  timeZone: 'America/Bogota',
  trialEndsAt: new Date('2027-01-08T20:00:00Z'), // 15:00 hora local
  purgeAt: new Date('2027-04-01T15:00:00Z'), // 10:00 hora local
};

describe('textos del ciclo de vida de la membresía', () => {
  it('el aviso de 2 días menciona el negocio y la fecha', () => {
    const message = trialEndingInTwoDays(facts);
    expect(message.body).toContain('Barbería Prueba');
    expect(message.body).toContain('8 de enero');
  });

  it('el aviso del último día menciona la hora', () => {
    expect(trialEndingToday(facts).body).toContain('3:00');
  });

  it('el vencimiento menciona los 90 días y la fecha de eliminación', () => {
    const message = membershipExpired(facts);
    expect(message.body).toContain('90 días');
    expect(message.body).toContain('1 de abril de 2027');
  });

  it('el aviso de purga incluye los días que faltan', () => {
    expect(purgeWarning(facts, 7).title).toContain('7 días');
    expect(purgeWarning(facts, 30).title).toContain('30 días');
  });

  it('el aviso de datos eliminados lo dice claramente', () => {
    expect(dataPurged(facts).title).toContain('eliminaron');
  });
});
