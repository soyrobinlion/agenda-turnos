import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '../auth/auth.decorators';
import type { AuthUser } from '../auth/auth.types';
import {
  CreateTimeOffDto,
  ListTimeOffQueryDto,
  SetWorkingHoursDto,
} from './schedule.dto';
import { TimeOffService } from './time-off.service';
import { WorkingHoursService } from './working-hours.service';

@Controller('businesses/:businessId/working-hours')
export class WorkingHoursController {
  constructor(private readonly workingHours: WorkingHoursService) {}

  @Get()
  get(
    @CurrentUser() user: AuthUser,
    @Param('businessId', ParseUUIDPipe) businessId: string,
  ) {
    return this.workingHours.get(user.id, businessId);
  }

  @Put()
  replace(
    @CurrentUser() user: AuthUser,
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Body() dto: SetWorkingHoursDto,
  ) {
    return this.workingHours.replace(user.id, businessId, dto);
  }
}

@Controller('businesses/:businessId/time-off')
export class TimeOffController {
  constructor(private readonly timeOff: TimeOffService) {}

  @Get()
  list(
    @CurrentUser() user: AuthUser,
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Query() query: ListTimeOffQueryDto,
  ) {
    return this.timeOff.list(user.id, businessId, query);
  }

  @Post()
  create(
    @CurrentUser() user: AuthUser,
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Body() dto: CreateTimeOffDto,
  ) {
    return this.timeOff.create(user.id, businessId, dto);
  }

  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete(':timeOffId')
  async remove(
    @CurrentUser() user: AuthUser,
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Param('timeOffId', ParseUUIDPipe) timeOffId: string,
  ): Promise<void> {
    await this.timeOff.remove(user.id, businessId, timeOffId);
  }
}
