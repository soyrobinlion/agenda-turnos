import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { BusinessAccessService } from '../businesses/business-access.service';
import { PrismaService } from '../prisma/prisma.service';
import type { UpdateClientDto } from './owner.dto';

@Injectable()
export class BusinessClientsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: BusinessAccessService,
  ) {}

  // Personas que han reservado alguna vez en el negocio.
  async list(userId: string, businessId: string) {
    await this.access.requireOwner(userId, businessId);
    const rows = await this.prisma.businessClient.findMany({
      where: { businessId },
      orderBy: { createdAt: 'desc' },
      take: 200,
      select: {
        userId: true,
        isBlocked: true,
        ownerNotes: true,
        createdAt: true,
        user: { select: { fullName: true, phone: true } },
      },
    });
    return rows.map((row) => ({
      userId: row.userId,
      fullName: row.user.fullName,
      phone: row.user.phone,
      isBlocked: row.isBlocked,
      ownerNotes: row.ownerNotes,
      createdAt: row.createdAt,
    }));
  }

  // Bloquear no cancela los turnos futuros: devuelve cuántos quedan para que el
  // dueño decida.
  async update(
    userId: string,
    businessId: string,
    clientUserId: string,
    dto: UpdateClientDto,
  ) {
    await this.access.requireOwnerWithAccess(userId, businessId);
    if (dto.isBlocked === undefined && dto.ownerNotes === undefined) {
      throw new BadRequestException('Indica isBlocked, ownerNotes o ambos');
    }

    const link = await this.prisma.businessClient.findUnique({
      where: { businessId_userId: { businessId, userId: clientUserId } },
    });
    if (!link) throw new NotFoundException('Cliente no encontrado');

    const updated = await this.prisma.businessClient.update({
      where: { id: link.id },
      data: {
        isBlocked: dto.isBlocked,
        ownerNotes:
          dto.ownerNotes === undefined ? undefined : dto.ownerNotes || null,
      },
      select: { userId: true, isBlocked: true, ownerNotes: true },
    });

    if (dto.isBlocked !== undefined && dto.isBlocked !== link.isBlocked) {
      await this.prisma.auditLog.create({
        data: {
          actorUserId: userId,
          businessId,
          action: dto.isBlocked ? 'client.blocked' : 'client.unblocked',
          entityType: 'BusinessClient',
          entityId: link.id,
          metadata: { clientUserId },
        },
      });
    }

    const activeFutureAppointments = await this.prisma.appointment.count({
      where: {
        businessId,
        clientId: clientUserId,
        status: { in: ['PENDING', 'CONFIRMED'] },
        endsAt: { gt: new Date() },
      },
    });
    return { ...updated, activeFutureAppointments };
  }
}
