import { Inject, Injectable, Logger } from '@nestjs/common';
import { isUniqueViolation } from '../common/prisma-errors';
import { EmailService } from '../email/email.service';
import { PrismaService } from '../prisma/prisma.service';
import * as messages from './notification.messages';
import {
  PUSH_PROVIDER,
  type PushOutcome,
  type PushProvider,
} from './push.providers';

interface DeliverInput {
  userId: string;
  businessId: string;
  type: string;
  key: string; // identifica el aviso para no repetirlo
  title: string;
  body: string;
  data: Record<string, string>;
  email?: { to: string; name: string };
}

function firstFailure(outcomes: PushOutcome[]): string {
  for (const outcome of outcomes) {
    if (!outcome.ok) return outcome.error;
  }
  return 'Sin entrega';
}

// Los métodos públicos nunca lanzan errores: si algo falla se registra en el log,
// y la reserva o la cancelación que lo originó no se ve afectada.
@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(PUSH_PROVIDER) private readonly push: PushProvider,
    private readonly email: EmailService,
  ) {}

  appointmentBooked(appointmentId: string): Promise<void> {
    return this.safely(async () => {
      const context = await this.loadAppointment(appointmentId);
      if (!context) return;
      const { facts, businessId, client, owner } = context;
      const data = { type: 'appointment.booked', appointmentId };

      await this.deliver({
        userId: client.id,
        businessId,
        type: 'appointment.booked.client',
        key: `booked:${appointmentId}:client`,
        ...messages.bookedForClient(facts),
        data,
        email: { to: client.email, name: client.fullName },
      });
      if (owner) {
        await this.deliver({
          userId: owner.id,
          businessId,
          type: 'appointment.booked.owner',
          key: `booked:${appointmentId}:owner`,
          ...messages.bookedForOwner(facts),
          data,
        });
      }
    });
  }

  // by = quién canceló. Se avisa a la otra parte.
  appointmentCancelled(
    appointmentId: string,
    by: 'CLIENT' | 'OWNER',
  ): Promise<void> {
    return this.safely(async () => {
      const context = await this.loadAppointment(appointmentId);
      if (!context) return;
      const { facts, businessId, client, owner } = context;
      const data = { type: 'appointment.cancelled', appointmentId };

      if (by === 'OWNER') {
        await this.deliver({
          userId: client.id,
          businessId,
          type: 'appointment.cancelled.client',
          key: `cancelled:${appointmentId}:client`,
          ...messages.cancelledForClient(facts),
          data,
          email: { to: client.email, name: client.fullName },
        });
      } else if (owner) {
        await this.deliver({
          userId: owner.id,
          businessId,
          type: 'appointment.cancelled.owner',
          key: `cancelled:${appointmentId}:owner`,
          ...messages.cancelledForOwner(facts),
          data,
        });
      }
    });
  }

  private async loadAppointment(appointmentId: string) {
    const appointment = await this.prisma.appointment.findUnique({
      where: { id: appointmentId },
      select: {
        businessId: true,
        startsAt: true,
        serviceName: true,
        cancellationReason: true,
        client: { select: { id: true, fullName: true, email: true } },
        business: {
          select: {
            name: true,
            timezone: true,
            members: {
              where: { role: 'OWNER', isActive: true },
              take: 1,
              select: {
                user: { select: { id: true, fullName: true, email: true } },
              },
            },
          },
        },
      },
    });
    if (!appointment) return null;

    const facts: messages.AppointmentFacts = {
      serviceName: appointment.serviceName,
      startsAt: appointment.startsAt,
      timeZone: appointment.business.timezone,
      businessName: appointment.business.name,
      clientName: appointment.client.fullName,
      reason: appointment.cancellationReason,
    };
    return {
      facts,
      businessId: appointment.businessId,
      client: appointment.client,
      owner: appointment.business.members[0]?.user ?? null,
    };
  }

  private async deliver(input: DeliverInput): Promise<void> {
    await this.sendPush(input);
    if (input.email) await this.sendEmail(input, input.email);
  }

  private async sendPush(input: DeliverInput): Promise<void> {
    const devices = await this.prisma.deviceToken.findMany({
      where: { userId: input.userId },
      select: { id: true, token: true },
    });
    if (devices.length === 0) return;

    const log = await this.claim(input, 'PUSH');
    if (!log) return; // ya se envió

    const outcomes = await this.push.send(
      devices.map((device) => ({
        to: device.token,
        title: input.title,
        body: input.body,
        data: input.data,
      })),
    );

    // Los dispositivos que Expo ya no reconoce se borran.
    const invalid = devices
      .filter((_, index) => {
        const outcome = outcomes[index];
        return outcome !== undefined && !outcome.ok && outcome.invalidToken;
      })
      .map((device) => device.id);
    if (invalid.length > 0) {
      await this.prisma.deviceToken.deleteMany({
        where: { id: { in: invalid } },
      });
    }

    const delivered = outcomes.some((outcome) => outcome.ok);
    await this.prisma.notification.update({
      where: { id: log.id },
      data: delivered
        ? { status: 'SENT', sentAt: new Date() }
        : { status: 'FAILED', error: firstFailure(outcomes) },
    });
  }

  private async sendEmail(
    input: DeliverInput,
    recipient: { to: string; name: string },
  ): Promise<void> {
    const log = await this.claim(input, 'EMAIL');
    if (!log) return; // ya se envió

    // El servicio de correo no lanza errores: "SENT" significa "se intentó enviar".
    await this.email.deliver(
      this.email.compose(recipient.to, input.title, recipient.name, [input.body]),
    );
    await this.prisma.notification.update({
      where: { id: log.id },
      data: { status: 'SENT', sentAt: new Date() },
    });
  }

  // Registra el aviso. Si ya existía (misma clave), devuelve null.
  private async claim(
    input: DeliverInput,
    channel: 'PUSH' | 'EMAIL',
  ): Promise<{ id: string } | null> {
    try {
      return await this.prisma.notification.create({
        data: {
          userId: input.userId,
          businessId: input.businessId,
          type: input.type,
          channel,
          title: input.title,
          body: input.body,
          payload: input.data,
          dedupeKey: `${input.key}:${channel.toLowerCase()}`,
        },
        select: { id: true },
      });
    } catch (error) {
      if (isUniqueViolation(error)) return null;
      throw error;
    }
  }

  private async safely(task: () => Promise<void>): Promise<void> {
    try {
      await task();
    } catch (error) {
      this.logger.error(
        `No se pudo procesar la notificación: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }
}
