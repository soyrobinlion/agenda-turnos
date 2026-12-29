import { Module } from '@nestjs/common';
import { MembershipModule } from '../membership/membership.module';
import { CleanupJob } from './cleanup.job';
import { MembershipJob } from './membership.job';
import { RemindersJob } from './reminders.job';

@Module({
  imports: [MembershipModule],
  providers: [RemindersJob, CleanupJob, MembershipJob],
})
export class JobsModule {}
