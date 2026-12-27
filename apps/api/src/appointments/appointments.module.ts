import { Module } from '@nestjs/common';
import { BusinessesModule } from '../businesses/businesses.module';
import {
  AppointmentsController,
  PublicAvailabilityController,
} from './appointments.controller';
import { AppointmentsService } from './appointments.service';
import { AvailabilityService } from './availability.service';
import { BusinessClientsService } from './business-clients.service';
import { OwnerAppointmentsService } from './owner-appointments.service';
import {
  BusinessClientsController,
  OwnerAppointmentsController,
} from './owner.controller';

@Module({
  imports: [BusinessesModule],
  controllers: [
    PublicAvailabilityController,
    AppointmentsController,
    OwnerAppointmentsController,
    BusinessClientsController,
  ],
  providers: [
    AvailabilityService,
    AppointmentsService,
    OwnerAppointmentsService,
    BusinessClientsService,
  ],
  exports: [AvailabilityService],
})
export class AppointmentsModule {}
