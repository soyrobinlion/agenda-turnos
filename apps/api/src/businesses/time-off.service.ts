import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { BusinessAccessService } from './business-access.service';
import type { CreateTimeOffDto, ListTimeOffQueryDto } from './schedule.dto';

const MAX_BLOCK_DAYS = 366;
const MAX_CONFLICTS_SHOWN = 20;
const TIME_OFF_SELECT = {
  id: true,
  startsAt: true,
  endsAt: true,
  reason: true,
  createdAt: true,
} as const;

@Injectable()
export class TimeOffService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: BusinessAccessService,
  ) {}

  // Sin "from", lista los bloqueos que aún no terminan.
  async list(userId: string, businessId: string, query: ListTimeOffQueryDto) {
    const member = await this.access.requireOwner(userId, businessId);
    const from = query.from ? new Date(query.from) : new Date();
    const to = query.to ? new Date(query.to) : undefined;

    return this.prisma.timeOff.findMany({
      where: {
        memberId: member.id,
        endsAt: { gt: from },
        ...(to ? { startsAt: { lt: to } } : {}),
      },
      orderBy: { startsAt: 'asc' },
      select: TIME_OFF_SELECT,
    });
  }

  async create(userId: string, businessId: string, dto: CreateTimeOffDto) {
    const member = await this.access.requireOwnerWithAccess(userId, businessId);

    const startsAt = new Date(dto.startsAt);
    const endsAt = new Date(dto.endsAt);
    if (endsAt <= startsAt) {
      throw new BadRequestException(
        'La fecha de fin debe ser posterior a la de inicio',
      );
    }
    if (endsAt.getTime() - startsAt.getTime() > MAX_BLOCK_DAYS * 86_400_000) {
      throw new BadRequestException(
        `El bloqueo no puede durar más de ${MAX_BLOCK_DAYS} días`,
      );
    }
    if (endsAt <= new Date()) {
      throw new BadRequestException('El bloqueo debe terminar en el futuro');
    }

    // No se puede bloquear un horario donde ya hay turnos activos.
    const conflicts = await this.prisma.appointment.findMany({
      where: {
        providerId: member.id,
        status: { in: ['PENDING', 'CONFIRMED'] },
        startsAt: { lt: endsAt },
        endsAt: { gt: startsAt },
      },
      orderBy: { startsAt: 'asc' },
      take: MAX_CONFLICTS_SHOWN,
      select: { id: true, startsAt: true, endsAt: true, serviceName: true },
    });
    if (conflicts.length > 0) {
      throw new ConflictException({
        code: 'TIME_OFF_CONFLICT',
        message: 'Hay turnos en ese horario. Cancélalos antes de bloquearlo',
        conflicts,
      });
    }

    return this.prisma.timeOff.create({
      data: {
        businessId,
        memberId: member.id,
        startsAt,
        endsAt,
        reason: dto.reason || null,
      },
      select: TIME_OFF_SELECT,
    });
  }

  async remove(
    userId: string,
    businessId: string,
    timeOffId: string,
  ): Promise<void> {
    const member = await this.access.requireOwnerWithAccess(userId, businessId);
    const result = await this.prisma.timeOff.deleteMany({
      where: { id: timeOffId, memberId: member.id },
    });
    if (result.count === 0) {
      throw new NotFoundException('Bloqueo no encontrado');
    }
  }
}
