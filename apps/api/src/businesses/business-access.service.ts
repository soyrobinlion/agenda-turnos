import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class BusinessAccessService {
  constructor(private readonly prisma: PrismaService) {}

  // Exige que el usuario sea dueño activo del negocio. Si no lo es, responde 404
  // para no revelar si el negocio existe.
  async requireOwner(userId: string, businessId: string) {
    const member = await this.prisma.businessMember.findUnique({
      where: { businessId_userId: { businessId, userId } },
    });
    if (!member || !member.isActive || member.role !== 'OWNER') {
      throw new NotFoundException('Negocio no encontrado');
    }
    return member;
  }
}
