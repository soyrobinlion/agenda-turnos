import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DateTime } from 'luxon';
import { BusinessAccessService } from '../businesses/business-access.service';
import { PrismaService } from '../prisma/prisma.service';
import type { OwnerAppointmentsQueryDto } from './owner.dto';

const MAX_RANGE_DAYS = 62;
const NOT_CANCELLABLE = {
  code: 'NOT_CANCELLABLE',
  message: 'Este turno ya no se puede cancelar',
};
const NOT_OPEN = {
  code: 'NOT_OPEN',
  message: 'Este turno ya está cerrado o cancelado',
};

const activeStatuses = (): ('PENDING' | 'CONFIRMED')[] => [
  'PENDING',
  'CONFIRMED',
];

@Injectable()
export class OwnerAppointmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: BusinessAccessService,
  ) {}

  // Sin "from" empieza hoy (hora del negocio); sin "to" abarca 7 días.
  async list(
    userId: string,
    businessId: string,
    query: OwnerAppointmentsQueryDto,
  ) {
    const member = await this.access.requireOwner(userId, businessId);
    const business = await this.prisma.business.findUniqueOrThrow({
      where: { id: businessId },
      select: { timezone: true },
    });

    const from = query.from
      ? new Date(query.from)
      : DateTime.now().setZone(business.timezone).startOf('day').toJSDate();
    const to = query.to
      ? new Date(query.to)
      : new Date(from.getTime() + 7 * 86_400_000);
    if (to <= from) {
      throw new BadRequestException(
        'La fecha final debe ser posterior a la inicial',
      );
    }
    if (to.getTime() - from.getTime() > MAX_RANGE_DAYS * 86_400_000) {
      throw new BadRequestException(
        `El rango máximo es de ${MAX_RANGE_DAYS} días`,
      );
    }

    return this.prisma.appointment.findMany({
      where: {
        providerId: member.id,
        startsAt: { gte: from, lt: to },
        ...(query.status ? { status: query.status } : {}),
      },
      orderBy: { startsAt: 'asc' },
      take: 200,
      select: {
        id: true,
        startsAt: true,
        endsAt: true,
        status: true,
        serviceName: true,
        servicePrice: true,
        notes: true,
        cancelledAt: true,
        cancelledBy: true,
        cancellationReason: true,
        client: { select: { id: true, fullName: true, phone: true } },
      },
    });
  }

  // El dueño puede cancelar en cualquier momento antes de que empiece el turno.
  async cancel(
    userId: string,
    businessId: string,
    appointmentId: string,
    reason?: string,
  ): Promise<void> {
    const member = await this.access.requireOwner(userId, businessId);
    const appointment = await this.prisma.appointment.findFirst({
      where: { id: appointmentId, businessId, providerId: member.id },
      select: { status: true, startsAt: true, clientId: true },
    });
    if (!appointment) throw new NotFoundException('Turno no encontrado');
    if (appointment.status !== 'PENDING' && appointment.status !== 'CONFIRMED') {
      throw new ConflictException(NOT_CANCELLABLE);
    }

    const now = new Date();
    if (appointment.startsAt <= now) {
      throw new ConflictException({
        code: 'ALREADY_STARTED',
        message:
          'El turno ya comenzó: márcalo como completado o como no asistió',
      });
    }

    const result = await this.prisma.appointment.updateMany({
      where: { id: appointmentId, businessId, status: { in: activeStatuses() } },
      data: {
        status: 'CANCELLED',
        cancelledAt: now,
        cancelledBy: 'OWNER',
        cancellationReason: reason || null,
      },
    });
    if (result.count === 0) throw new ConflictException(NOT_CANCELLABLE);

    await this.prisma.auditLog.create({
      data: {
        actorUserId: userId,
        businessId,
        action: 'appointment.cancelled_by_owner',
        entityType: 'Appointment',
        entityId: appointmentId,
        metadata: { clientId: appointment.clientId },
      },
    });
  }

  complete(userId: string, businessId: string, appointmentId: string) {
    return this.close(userId, businessId, appointmentId, 'COMPLETED');
  }

  noShow(userId: string, businessId: string, appointmentId: string) {
    return this.close(userId, businessId, appointmentId, 'NO_SHOW');
  }

  // Cierra un turno que ya comenzó como completado o como "no asistió".
  private async close(
    userId: string,
    businessId: string,
    appointmentId: string,
    status: 'COMPLETED' | 'NO_SHOW',
  ) {
    const member = await this.access.requireOwner(userId, businessId);
    const appointment = await this.prisma.appointment.findFirst({
      where: { id: appointmentId, businessId, providerId: member.id },
      select: { status: true, startsAt: true },
    });
    if (!appointment) throw new NotFoundException('Turno no encontrado');
    if (appointment.status !== 'PENDING' && appointment.status !== 'CONFIRMED') {
      throw new ConflictException(NOT_OPEN);
    }
    if (appointment.startsAt > new Date()) {
      throw new ConflictException({
        code: 'TOO_EARLY',
        message: 'Solo puedes cerrar el turno cuando ya comenzó',
      });
    }

    const result = await this.prisma.appointment.updateMany({
      where: { id: appointmentId, businessId, status: { in: activeStatuses() } },
      data: { status },
    });
    if (result.count === 0) throw new ConflictException(NOT_OPEN);

    return this.prisma.appointment.findUniqueOrThrow({
      where: { id: appointmentId },
      select: {
        id: true,
        status: true,
        startsAt: true,
        endsAt: true,
        serviceName: true,
      },
    });
  }
}
