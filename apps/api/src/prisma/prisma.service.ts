import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client';

// Cliente de Prisma 7 con el adaptador de PostgreSQL.
// Este es el ÚNICO lugar donde se crea la conexión a la base de datos.
@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  constructor(config: ConfigService) {
    const adapter = new PrismaPg({
      connectionString: config.getOrThrow<string>('DATABASE_URL'),
    });
    super({ adapter });
  }

  async onModuleInit(): Promise<void> {
    const logger = new Logger(PrismaService.name);
    try {
      await this.$connect();
      await this.$queryRaw`SELECT 1`;
      logger.log('Conexión con la base de datos establecida');
    } catch (error) {
      logger.error(
        'No se pudo conectar con la base de datos. Revisa DATABASE_URL y que PostgreSQL esté encendido.',
      );
      throw error;
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
