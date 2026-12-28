import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import { asBoolean } from '../auth/auth.utils';
import { reminderForClient } from '../notifications/notification.messages';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { parseReminderHours, reminderWindow } from './reminder-window';

const BATCH_SIZE = 100;

@Injectable()
export class RemindersJob {
  private readonly logger = new Logger(RemindersJob.name);
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly config: ConfigService,
  ) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async handleCron(): Promise<void> {
    if (!asBoolean(this.config.get('JOBS_ENABLED'), true) || this.running) {
      return;
    }
    this.running = true;
    try {
      const sent = await this.sendDueReminders(new Date());
      if (sent > 0) this.logger.log(`Recordatorios procesados: ${sent}`);
    } catch (error) {
      this.logger.error(
        `Falló la tarea de recordatorios: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    } finally {
      this.running = false;
    }
  }

  async sendDueReminders(now: Date): Promise<number> {
    const hours = parseReminderHours(this.config.get('REMINDER_HOURS_BEFORE'));
    const window = reminderWindow(now, hours);

    const due = await this.prisma.appointment.findMany({
      where: {
        status: 'CONFIRMED',
        reminderSentAt: null,
        startsAt: { gt: window.startsAfter, lte: window.startsUntil },
        createdAt: { lt: window.createdBefore },
      },
      orderBy: { startsAt: 'asc' },
      take: BATCH_SIZE,
      select: { id: true },
    });

    let processed = 0;
    for (const appointment of due) {
      try {
        await this.sendReminder(appointment.id);
        // Solo se marca si no hubo errores: si falla, se reintenta al minuto.
        await this.prisma.appointment.updateMany({
          where: { id: appointment.id, reminderSentAt: null },
          data: { reminderSentAt: now },
        });
        processed += 1;
      } catch (error) {
        this.logger.error(
          `No se pudo enviar el recordatorio del turno ${appointment.id}: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }
    }
    return processed;
  }

  private async sendReminder(appointmentId: string): Promise<void> {
    const context = await this.notifications.loadAppointment(appointmentId);
    if (!context) return;
    const { facts, businessId, client } = context;

    await this.notifications.deliver({
      userId: client.id,
      businessId,
      type: 'appointment.reminder.client',
      key: `reminder:${appointmentId}:client`,
      ...reminderForClient(facts),
      data: { type: 'appointment.reminder', appointmentId },
      email: { to: client.email, name: client.fullName },
    });
  }
}
