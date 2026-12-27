import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { RegisterDeviceDto } from './notifications.dto';

const MAX_DEVICES_PER_USER = 10;

@Injectable()
export class DevicesService {
  constructor(private readonly prisma: PrismaService) {}

  // Si el token ya existía (por ejemplo, otro usuario inició sesión en el mismo
  // teléfono), pasa a pertenecer al usuario actual.
  async register(userId: string, dto: RegisterDeviceDto): Promise<void> {
    await this.prisma.deviceToken.upsert({
      where: { token: dto.token },
      create: { userId, token: dto.token, platform: dto.platform },
      update: { userId, platform: dto.platform, lastSeenAt: new Date() },
    });

    // Conserva solo los dispositivos más recientes de cada usuario.
    const stale = await this.prisma.deviceToken.findMany({
      where: { userId },
      orderBy: { lastSeenAt: 'desc' },
      skip: MAX_DEVICES_PER_USER,
      select: { id: true },
    });
    if (stale.length > 0) {
      await this.prisma.deviceToken.deleteMany({
        where: { id: { in: stale.map((device) => device.id) } },
      });
    }
  }

  async unregister(userId: string, token: string): Promise<void> {
    await this.prisma.deviceToken.deleteMany({ where: { userId, token } });
  }
}
