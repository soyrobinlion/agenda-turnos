import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import { asBoolean } from '../auth/auth.utils';
import { MembershipService } from '../membership/membership.service';

@Injectable()
export class MembershipJob {
  private readonly logger = new Logger(MembershipJob.name);
  private readonly running = new Set<string>();

  constructor(
    private readonly membership: MembershipService,
    private readonly config: ConfigService,
  ) {}

  // Cada minuto: vence las membresías cuyo plazo terminó.
  @Cron(CronExpression.EVERY_MINUTE)
  expire(): Promise<void> {
    return this.guarded('expire', async (now) => {
      const expired = await this.membership.expireDue(now);
      if (expired > 0) this.logger.log(`Membresías vencidas: ${expired}`);
    });
  }

  // Cada 5 minutos: avisos de fin de prueba, avisos de purga y purga de datos.
  @Cron('0 */5 * * * *')
  lifecycle(): Promise<void> {
    return this.guarded('lifecycle', async (now) => {
      const trial = await this.membership.sendTrialNotices(now);
      const warnings = await this.membership.sendPurgeWarnings(now);
      const purgeEnabled = asBoolean(this.config.get('PURGE_ENABLED'), true);
      const purged = purgeEnabled ? await this.membership.purgeDue(now) : 0;
      if (trial + warnings + purged > 0) {
        this.logger.log(
          `Avisos de prueba: ${trial}, avisos de purga: ${warnings}, negocios purgados: ${purged}`,
        );
      }
    });
  }

  private async guarded(
    name: string,
    task: (now: Date) => Promise<void>,
  ): Promise<void> {
    if (!asBoolean(this.config.get('JOBS_ENABLED'), true)) return;
    if (this.running.has(name)) return;
    this.running.add(name);
    try {
      await task(new Date());
    } catch (error) {
      this.logger.error(
        `Falló la tarea ${name}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    } finally {
      this.running.delete(name);
    }
  }
}
