import { Injectable, Logger } from '@nestjs/common';
import type { MessageText } from '../notifications/notification.messages';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import * as messages from './membership.messages';
import {
  dueTrialNotices,
  duePurgeWarnings,
  PAYMENT_PROCESSING_MAX_HOURS,
  purgeDateFrom,
} from './membership.rules';

const DAY = 86_400_000;

interface OwnerContext {
  businessId: string;
  owner: { id: string; fullName: string; email: string };
  facts: messages.MembershipFacts;
}

@Injectable()
export class MembershipService {
  private readonly logger = new Logger(MembershipService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  // Pasa a vencida toda membresía cuyo plazo terminó. Devuelve cuántas vencieron.
  async expireDue(now: Date): Promise<number> {
    const processingLimit = new Date(
      now.getTime() - PAYMENT_PROCESSING_MAX_HOURS * 3_600_000,
    );
    const candidates = await this.prisma.subscription.findMany({
      where: {
        OR: [
          { status: 'TRIALING', trialEndsAt: { lte: now } },
          { status: 'ACTIVE', currentPeriodEnd: { lte: now } },
          {
            status: 'PAYMENT_PROCESSING',
            paymentProcessingSince: { lte: processingLimit },
          },
          {
            status: 'PAYMENT_PROCESSING',
            paymentProcessingSince: null,
            updatedAt: { lte: processingLimit },
          },
        ],
      },
      take: 200,
      select: { id: true, businessId: true, status: true },
    });

    let expired = 0;
    for (const candidate of candidates) {
      try {
        // La condición sobre el estado evita vencer dos veces la misma membresía.
        const result = await this.prisma.subscription.updateMany({
          where: { id: candidate.id, status: candidate.status },
          data: {
            status: 'EXPIRED',
            expiredAt: now,
            dataPurgeAt: purgeDateFrom(now),
            paymentProcessingSince: null,
          },
        });
        if (result.count !== 1) continue;
        expired += 1;
        await this.notifyOwner(
          candidate.businessId,
          `expired:${candidate.id}:${now.getTime()}`,
          'membership.expired',
          messages.membershipExpired,
        );
      } catch (error) {
        this.logFailure(`vencer la membresía ${candidate.id}`, error);
      }
    }
    return expired;
  }

  // Avisos de fin de prueba. Devuelve cuántos avisos nuevos se enviaron.
  async sendTrialNotices(now: Date): Promise<number> {
    const trials = await this.prisma.subscription.findMany({
      where: {
        status: 'TRIALING',
        trialEndsAt: { gt: now, lte: new Date(now.getTime() + 2 * DAY) },
      },
      take: 200,
      select: {
        id: true,
        businessId: true,
        trialEndsAt: true,
        business: { select: { timezone: true } },
      },
    });

    let sent = 0;
    for (const trial of trials) {
      if (!trial.trialEndsAt) continue;
      for (const notice of dueTrialNotices(
        now,
        trial.trialEndsAt,
        trial.business.timezone,
      )) {
        try {
          const twoDays = notice === 'TWO_DAYS';
          const delivered = await this.notifyOwner(
            trial.businessId,
            `trial-ending:${trial.id}:${twoDays ? '2d' : 'last-day'}`,
            'membership.trial_ending',
            twoDays ? messages.trialEndingInTwoDays : messages.trialEndingToday,
          );
          if (delivered) sent += 1;
        } catch (error) {
          this.logFailure(`avisar el fin de prueba ${trial.id}`, error);
        }
      }
    }
    return sent;
  }

  // Avisos de eliminación de datos (30 y 7 días antes).
  async sendPurgeWarnings(now: Date): Promise<number> {
    const expired = await this.prisma.subscription.findMany({
      where: {
        status: 'EXPIRED',
        dataPurgeAt: { gt: now, lte: new Date(now.getTime() + 30 * DAY) },
        business: { purgedAt: null },
      },
      take: 200,
      select: { id: true, businessId: true, dataPurgeAt: true },
    });

    let sent = 0;
    for (const item of expired) {
      if (!item.dataPurgeAt) continue;
      for (const warning of duePurgeWarnings(now, item.dataPurgeAt)) {
        try {
          const thirty = warning === 'THIRTY_DAYS';
          const delivered = await this.notifyOwner(
            item.businessId,
            `purge-warning:${item.id}:${item.dataPurgeAt.getTime()}:${thirty ? '30d' : '7d'}`,
            'membership.purge_warning',
            (facts) => messages.purgeWarning(facts, thirty ? 30 : 7),
          );
          if (delivered) sent += 1;
        } catch (error) {
          this.logFailure(`avisar la purga ${item.id}`, error);
        }
      }
    }
    return sent;
  }

  // Elimina los datos de los negocios vencidos hace más de 90 días.
  async purgeDue(now: Date): Promise<number> {
    const due = await this.prisma.subscription.findMany({
      where: {
        status: 'EXPIRED',
        dataPurgeAt: { lte: now },
        business: { purgedAt: null },
      },
      take: 20,
      select: { id: true, businessId: true },
    });

    let purged = 0;
    for (const item of due) {
      try {
        // El nombre se lee antes de la purga, que lo reemplaza.
        const context = await this.loadOwnerContext(item.businessId);
        if (!(await this.purgeBusiness(item.businessId, now))) continue;
        purged += 1;
        this.logger.warn(`Datos del negocio ${item.businessId} eliminados`);
        if (context) {
          await this.deliverToOwner(
            context,
            `purged:${item.id}`,
            'membership.data_purged',
            messages.dataPurged(context.facts),
          );
        }
      } catch (error) {
        this.logFailure(`purgar el negocio ${item.businessId}`, error);
      }
    }
    return purged;
  }

  // Borra los datos operativos y deja la fila del negocio "limpia", para conservar
  // los pagos y la auditoría. Es irreversible.
  private purgeBusiness(businessId: string, now: Date): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const claimed = await tx.business.updateMany({
        where: { id: businessId, purgedAt: null },
        data: { purgedAt: now },
      });
      if (claimed.count === 0) return false;

      await tx.appointment.deleteMany({ where: { businessId } });
      await tx.timeOff.deleteMany({ where: { businessId } });
      await tx.workingHours.deleteMany({ where: { businessId } });
      await tx.service.deleteMany({ where: { businessId } });
      await tx.businessClient.deleteMany({ where: { businessId } });
      await tx.paymentSource.deleteMany({ where: { businessId } });
      await tx.notification.deleteMany({ where: { businessId } });
      // El dueño queda libre para crear un negocio nuevo.
      await tx.businessMember.updateMany({
        where: { businessId },
        data: { isActive: false },
      });
      await tx.business.update({
        where: { id: businessId },
        data: {
          isActive: false,
          name: 'Negocio eliminado',
          slug: `eliminado-${businessId}`,
          description: null,
          phone: null,
          address: null,
        },
      });
      return true;
    });
  }

  private async loadOwnerContext(businessId: string): Promise<OwnerContext | null> {
    const business = await this.prisma.business.findUnique({
      where: { id: businessId },
      select: {
        name: true,
        timezone: true,
        subscription: { select: { trialEndsAt: true, dataPurgeAt: true } },
        members: {
          where: { role: 'OWNER' },
          take: 1,
          select: {
            user: { select: { id: true, fullName: true, email: true } },
          },
        },
      },
    });
    const owner = business?.members[0]?.user;
    if (!business || !owner) return null;

    return {
      businessId,
      owner,
      facts: {
        businessName: business.name,
        timeZone: business.timezone,
        trialEndsAt: business.subscription?.trialEndsAt ?? null,
        purgeAt: business.subscription?.dataPurgeAt ?? null,
      },
    };
  }

  private async notifyOwner(
    businessId: string,
    key: string,
    type: string,
    build: (facts: messages.MembershipFacts) => MessageText,
  ): Promise<boolean> {
    const context = await this.loadOwnerContext(businessId);
    if (!context) return false;
    return this.deliverToOwner(context, key, type, build(context.facts));
  }

  // Devuelve false si ese aviso ya se había enviado.
  private async deliverToOwner(
    context: OwnerContext,
    key: string,
    type: string,
    message: MessageText,
  ): Promise<boolean> {
    const already = await this.prisma.notification.findFirst({
      where: { dedupeKey: { startsWith: `${key}:` } },
      select: { id: true },
    });
    if (already) return false;

    await this.notifications.deliver({
      userId: context.owner.id,
      businessId: context.businessId,
      type,
      key,
      ...message,
      data: { type },
      email: { to: context.owner.email, name: context.owner.fullName },
    });
    return true;
  }

  private logFailure(action: string, error: unknown): void {
    this.logger.error(
      `No se pudo ${action}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}
