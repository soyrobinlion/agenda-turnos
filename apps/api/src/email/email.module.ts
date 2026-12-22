import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ConsoleEmailProvider,
  EMAIL_PROVIDER,
  type EmailProvider,
  ResendEmailProvider,
} from './email.providers';
import { EmailService } from './email.service';

@Global()
@Module({
  providers: [
    {
      provide: EMAIL_PROVIDER,
      inject: [ConfigService],
      useFactory: (config: ConfigService): EmailProvider => {
        if (String(config.get('EMAIL_PROVIDER')) === 'resend') {
          return new ResendEmailProvider(
            config.getOrThrow<string>('RESEND_API_KEY'),
            config.getOrThrow<string>('EMAIL_FROM'),
          );
        }
        return new ConsoleEmailProvider();
      },
    },
    EmailService,
  ],
  exports: [EmailService],
})
export class EmailModule {}
