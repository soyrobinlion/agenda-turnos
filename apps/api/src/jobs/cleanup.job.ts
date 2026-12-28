import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import { asBoolean } from '../auth/auth.utils';
import { PrismaService } from '../prisma/prisma.service';

const RETENTION_DAYS = 7;

// Borra tokens de sesión y de un solo uso que ya no sirven.
@Injectable()
export class CleanupJob {
  private readonly logger = new Logger(CleanupJob.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  // Todos los días a las 03:30 (hora del servidor).
  @Cron('0 30 3 * * *')
  async handleCron(): Promise<void> {
    if (!asBoolean(this.config.get('JOBS_ENABLED'), true)) return;
    try {
      await this.cleanTokens(new Date());
    } catch (error) {
      this.logger.error(
        `Falló la limpieza de tokens: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  async cleanTokens(now: Date): Promise<void> {
    const cutoff = new Date(now.getTime() - RETENTION_DAYS * 86_400_000);

    const refresh = await this.prisma.refreshToken.deleteMany({
      where: {
        OR: [{ expiresAt: { lt: cutoff } }, { revokedAt: { lt: cutoff } }],
      },
    });
    const oneTime = await this.prisma.authToken.deleteMany({
      where: {
        OR: [{ expiresAt: { lt: cutoff } }, { usedAt: { lt: cutoff } }],
      },
    });

    if (refresh.count + oneTime.count > 0) {
      this.logger.log(
        `Tokens eliminados: ${refresh.count} de sesión y ${oneTime.count} de un solo uso`,
      );
    }
  }
}
