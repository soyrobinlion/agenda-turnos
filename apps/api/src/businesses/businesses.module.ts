import { Module } from '@nestjs/common';
import { BusinessAccessService } from './business-access.service';
import {
  BusinessesController,
  PublicBusinessesController,
} from './businesses.controller';
import { BusinessesService } from './businesses.service';
import { ServicesController } from './services.controller';
import { ServicesService } from './services.service';

@Module({
  controllers: [
    BusinessesController,
    PublicBusinessesController,
    ServicesController,
  ],
  providers: [BusinessAccessService, BusinessesService, ServicesService],
  exports: [BusinessAccessService],
})
export class BusinessesModule {}
