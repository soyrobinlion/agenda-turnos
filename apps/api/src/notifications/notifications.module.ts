import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DevicesController } from './devices.controller';
import { DevicesService } from './devices.service';
import { NotificationsService } from './notifications.service';
import {
  ConsolePushProvider,
  ExpoPushProvider,
  PUSH_PROVIDER,
  type PushProvider,
} from './push.providers';

@Global()
@Module({
  controllers: [DevicesController],
  providers: [
    {
      provide: PUSH_PROVIDER,
      inject: [ConfigService],
      useFactory: (config: ConfigService): PushProvider => {
        if (String(config.get('PUSH_PROVIDER')) === 'expo') {
          const token = String(config.get('EXPO_ACCESS_TOKEN') ?? '').trim();
          return new ExpoPushProvider(token === '' ? undefined : token);
        }
        return new ConsolePushProvider();
      },
    },
    NotificationsService,
    DevicesService,
  ],
  exports: [NotificationsService],
})
export class NotificationsModule {}
