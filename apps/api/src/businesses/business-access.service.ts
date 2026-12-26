import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { subscriptionAllowsAccess } from './business.utils';

@Injectable()
export class BusinessAccessService {
  constructor(private readonly prisma: PrismaService) {}

  // Para consultar: exige ser dueño activo del negocio. Si no lo es, responde 404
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

  // Para modificar: además exige membresía vigente. Con la membresía vencida el
  // negocio queda en solo lectura.
  async requireOwnerWithAccess(userId: string, businessId: string) {
    const member = await this.requireOwner(userId, businessId);
    const subscription = await this.prisma.subscription.findUnique({
      where: { businessId },
      select: { status: true, trialEndsAt: true, currentPeriodEnd: true },
    });
    if (!subscriptionAllowsAccess(subscription)) {
      throw new ForbiddenException({
        code: 'SUBSCRIPTION_REQUIRED',
        message: 'Tu membresía venció. Actívala para hacer cambios',
      });
    }
    return member;
  }
}
