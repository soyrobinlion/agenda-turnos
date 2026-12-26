import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { BusinessAccessService } from './business-access.service';
import type { CreateServiceDto, UpdateServiceDto } from './businesses.dto';

@Injectable()
export class ServicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: BusinessAccessService,
  ) {}

  async list(userId: string, businessId: string) {
    await this.access.requireOwner(userId, businessId);
    return this.prisma.service.findMany({
      where: { businessId },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
  }

  async create(userId: string, businessId: string, dto: CreateServiceDto) {
    await this.access.requireOwnerWithAccess(userId, businessId);
    return this.prisma.service.create({
      data: {
        businessId,
        name: dto.name,
        description: dto.description || null,
        durationMinutes: dto.durationMinutes,
        price: dto.price ?? null,
        sortOrder: dto.sortOrder ?? 0,
      },
    });
  }

  async update(
    userId: string,
    businessId: string,
    serviceId: string,
    dto: UpdateServiceDto,
  ) {
    await this.access.requireOwnerWithAccess(userId, businessId);
    const result = await this.prisma.service.updateMany({
      where: { id: serviceId, businessId },
      data: {
        name: dto.name,
        description:
          dto.description === undefined ? undefined : dto.description || null,
        durationMinutes: dto.durationMinutes,
        price: dto.price,
        sortOrder: dto.sortOrder,
        isActive: dto.isActive,
      },
    });
    if (result.count === 0) {
      throw new NotFoundException('Servicio no encontrado');
    }
    return this.prisma.service.findUniqueOrThrow({ where: { id: serviceId } });
  }

  // "Eliminar" = desactivar, para conservar el historial de turnos.
  async deactivate(
    userId: string,
    businessId: string,
    serviceId: string,
  ): Promise<void> {
    await this.access.requireOwnerWithAccess(userId, businessId);
    const result = await this.prisma.service.updateMany({
      where: { id: serviceId, businessId },
      data: { isActive: false },
    });
    if (result.count === 0) {
      throw new NotFoundException('Servicio no encontrado');
    }
  }
}
