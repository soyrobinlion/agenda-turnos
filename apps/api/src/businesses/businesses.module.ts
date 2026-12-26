import { Module } from '@nestjs/common';
import { BusinessAccessService } from './business-access.service';
import {
  BusinessesController,
  PublicBusinessesController,
} from './businesses.controller';
import { BusinessesService } from './businesses.service';
import { TimeOffController, WorkingHoursController } from './schedule.controller';
import { ServicesController } from './services.controller';
import { ServicesService } from './services.service';
import { TimeOffService } from './time-off.service';
import { WorkingHoursService } from './working-hours.service';

@Module({
  controllers: [
    BusinessesController,
    PublicBusinessesController,
    ServicesController,
    WorkingHoursController,
    TimeOffController,
  ],
  providers: [
    BusinessAccessService,
    BusinessesService,
    ServicesService,
    WorkingHoursService,
    TimeOffService,
  ],
  exports: [BusinessAccessService],
})
export class BusinessesModule {}
