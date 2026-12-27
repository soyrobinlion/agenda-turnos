import {
  type AppointmentFacts,
  bookedForClient,
  bookedForOwner,
  cancelledForClient,
  cancelledForOwner,
  formatWhen,
  reminderForClient,
} from './notification.messages';

const facts: AppointmentFacts = {
  serviceName: 'Corte de cabello',
  startsAt: new Date('2027-01-05T14:00:00Z'), // 09:00 en Bogotá
  timeZone: 'America/Bogota',
  businessName: 'Barbería Prueba',
  clientName: 'Ana Pérez',
};

describe('formatWhen', () => {
  it('escribe la fecha en español y en la hora del negocio', () => {
    const text = formatWhen(facts.startsAt, facts.timeZone);
    expect(text).toContain('martes 5 de enero');
    expect(text).toContain('9:00');
  });
});

describe('textos de las notificaciones', () => {
  it('turno confirmado para el cliente', () => {
    const message = bookedForClient(facts);
    expect(message.title).toBe('Turno confirmado');
    expect(message.body).toContain('Corte de cabello');
    expect(message.body).toContain('Barbería Prueba');
  });

  it('nueva reserva para el dueño menciona al cliente', () => {
    expect(bookedForOwner(facts).body).toContain('Ana Pérez');
  });

  it('cancelación por el dueño incluye el motivo solo si existe', () => {
    expect(cancelledForClient({ ...facts, reason: 'Imprevisto' }).body).toContain(
      'Motivo: Imprevisto',
    );
    expect(cancelledForClient(facts).body).not.toContain('Motivo');
  });

  it('cancelación por el cliente menciona su nombre', () => {
    expect(cancelledForOwner(facts).body).toContain('Ana Pérez');
  });

  it('recordatorio para el cliente', () => {
    expect(reminderForClient(facts).title).toBe('Recordatorio de turno');
  });
});
