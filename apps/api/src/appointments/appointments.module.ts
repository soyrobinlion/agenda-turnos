import { Module } from '@nestjs/common';
import {
  AppointmentsController,
  PublicAvailabilityController,
} from './appointments.controller';
import { AppointmentsService } from './appointments.service';
import { AvailabilityService } from './availability.service';

@Module({
  controllers: [PublicAvailabilityController, AppointmentsController],
  providers: [AvailabilityService, AppointmentsService],
  exports: [AvailabilityService],
})
export class AppointmentsModule {}
