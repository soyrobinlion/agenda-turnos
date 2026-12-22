import { ServiceUnavailableException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service';
import { HealthController } from './health.controller';

describe('HealthController', () => {
  let databaseFails = false;
  const prismaFake = {
    $queryRaw: (): Promise<unknown[]> =>
      databaseFails
        ? Promise.reject(new Error('conexión caída'))
        : Promise.resolve([{ ok: 1 }]),
  };
  let controller: HealthController;

  beforeEach(async () => {
    databaseFails = false;
    const moduleRef = await Test.createTestingModule({
      controllers: [HealthController],
      providers: [{ provide: PrismaService, useValue: prismaFake }],
    }).compile();
    controller = moduleRef.get(HealthController);
  });

  it('responde ok cuando la base de datos responde', async () => {
    await expect(controller.check()).resolves.toMatchObject({
      status: 'ok',
      database: 'up',
    });
  });

  it('lanza 503 cuando la base de datos falla', async () => {
    databaseFails = true;
    await expect(controller.check()).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});
