import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { isExclusionViolation, isUniqueViolation } from '../common/prisma-errors';
import { PrismaService } from '../prisma/prisma.service';
import type { CreateAppointmentDto } from './appointments.dto';
import { AvailabilityService } from './availability.service';
import { localDateOf } from './slots';

const MAX_ACTIVE_PER_CLIENT = 3;
const SLOT_UNAVAILABLE = {
  code: 'SLOT_UNAVAILABLE',
  message: 'Ese horario ya no está disponible. Elige otro',
};
const NOT_CANCELLABLE = {
  code: 'NOT_CANCELLABLE',
  message: 'Este turno ya no se puede cancelar',
};

const activeStatuses = (): ('PENDING' | 'CONFIRMED')[] => [
  'PENDING',
  'CONFIRMED',
];
const closedStatuses = (): ('CANCELLED' | 'COMPLETED' | 'NO_SHOW')[] => [
  'CANCELLED',
  'COMPLETED',
  'NO_SHOW',
];

const APPOINTMENT_SELECT = {
  id: true,
  businessId: true,
  serviceId: true,
  startsAt: true,
  endsAt: true,
  status: true,
  serviceName: true,
  servicePrice: true,
  notes: true,
  cancelledAt: true,
  cancellationReason: true,
  createdAt: true,
} as const;

function describeMinutes(minutes: number): string {
  if (minutes % 60 === 0) {
    const hours = minutes / 60;
    return hours === 1 ? '1 hora' : `${hours} horas`;
  }
  return `${minutes} minutos`;
}

@Injectable()
export class AppointmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly availability: AvailabilityService,
  ) {}

  async book(userId: string, dto: CreateAppointmentDto) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { isActive: true, emailVerifiedAt: true },
    });
    if (!user || !user.isActive) {
      throw new UnauthorizedException('Sesión inválida o vencida');
    }
    if (!user.emailVerifiedAt) {
      throw new ForbiddenException({
        code: 'EMAIL_NOT_VERIFIED',
        message: 'Verifica tu correo para reservar',
      });
    }

    const context = await this.availability.loadBookable(
      { id: dto.businessId },
      dto.serviceId,
    );
    const { business, service, member } = context;
    if (!context.accepting) {
      throw new ConflictException({
        code: 'BOOKINGS_CLOSED',
        message: 'Este negocio no está recibiendo reservas por ahora',
      });
    }

    // El horario pedido debe ser uno de los horarios libres de ese día.
    const startsAt = new Date(dto.startsAt);
    const endsAt = new Date(startsAt.getTime() + service.durationMinutes * 60_000);
    const slots = await this.availability.slotsFor(
      context,
      localDateOf(startsAt, business.timezone),
    );
    if (!slots.some((slot) => slot.start.getTime() === startsAt.getTime())) {
      throw new ConflictException(SLOT_UNAVAILABLE);
    }

    const link = await this.prisma.businessClient.findUnique({
      where: { businessId_userId: { businessId: business.id, userId } },
    });
    if (link?.isBlocked) {
      throw new ForbiddenException({
        code: 'CLIENT_BLOCKED',
        message: 'No puedes reservar en este negocio',
      });
    }

    const active = await this.prisma.appointment.count({
      where: {
        businessId: business.id,
        clientId: userId,
        status: { in: activeStatuses() },
        endsAt: { gt: new Date() },
      },
    });
    if (active >= MAX_ACTIVE_PER_CLIENT) {
      throw new ConflictException({
        code: 'BOOKING_LIMIT',
        message: `Ya tienes ${MAX_ACTIVE_PER_CLIENT} turnos activos en este negocio`,
      });
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        await tx.businessClient.upsert({
          where: { businessId_userId: { businessId: business.id, userId } },
          create: { businessId: business.id, userId },
          update: {},
        });
        return tx.appointment.create({
          data: {
            businessId: business.id,
            serviceId: service.id,
            providerId: member.id,
            clientId: userId,
            startsAt,
            endsAt,
            serviceName: service.name,
            servicePrice: service.price,
            notes: dto.notes || null,
          },
          select: APPOINTMENT_SELECT,
        });
      });
    } catch (error) {
      // Dos personas pidieron el mismo horario a la vez: gana una sola.
      if (isExclusionViolation(error)) throw new ConflictException(SLOT_UNAVAILABLE);
      if (isUniqueViolation(error)) {
        throw new ConflictException({
          code: 'TRY_AGAIN',
          message: 'No se pudo completar la reserva. Inténtalo de nuevo',
        });
      }
      throw error;
    }
  }

  async mine(userId: string, scope: 'upcoming' | 'past' = 'upcoming') {
    const now = new Date();
    const upcoming = scope === 'upcoming';
    return this.prisma.appointment.findMany({
      where: upcoming
        ? {
            clientId: userId,
            status: { in: activeStatuses() },
            endsAt: { gt: now },
          }
        : {
            clientId: userId,
            OR: [{ endsAt: { lte: now } }, { status: { in: closedStatuses() } }],
          },
      orderBy: { startsAt: upcoming ? 'asc' : 'desc' },
      take: 50,
      select: {
        ...APPOINTMENT_SELECT,
        business: {
          select: {
            name: true,
            slug: true,
            timezone: true,
            phone: true,
            address: true,
          },
        },
      },
    });
  }

  async cancel(
    userId: string,
    appointmentId: string,
    reason?: string,
  ): Promise<void> {
    const appointment = await this.prisma.appointment.findFirst({
      where: { id: appointmentId, clientId: userId },
      select: {
        status: true,
        startsAt: true,
        business: { select: { cancellationWindowMinutes: true } },
      },
    });
    if (!appointment) throw new NotFoundException('Turno no encontrado');
    if (appointment.status !== 'PENDING' && appointment.status !== 'CONFIRMED') {
      throw new ConflictException(NOT_CANCELLABLE);
    }

    const now = new Date();
    const windowMinutes = appointment.business.cancellationWindowMinutes;
    if (now.getTime() > appointment.startsAt.getTime() - windowMinutes * 60_000) {
      throw new ConflictException({
        code: 'CANCELLATION_WINDOW',
        message: `Solo puedes cancelar hasta ${describeMinutes(windowMinutes)} antes del turno`,
      });
    }

    const result = await this.prisma.appointment.updateMany({
      where: {
        id: appointmentId,
        clientId: userId,
        status: { in: activeStatuses() },
      },
      data: {
        status: 'CANCELLED',
        cancelledAt: now,
        cancelledBy: 'CLIENT',
        cancellationReason: reason || null,
      },
    });
    if (result.count === 0) throw new ConflictException(NOT_CANCELLABLE);
  }
}
