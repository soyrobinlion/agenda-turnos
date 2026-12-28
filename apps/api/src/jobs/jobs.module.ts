import { Module } from '@nestjs/common';
import { CleanupJob } from './cleanup.job';
import { RemindersJob } from './reminders.job';

@Module({
  providers: [RemindersJob, CleanupJob],
})
export class JobsModule {}
