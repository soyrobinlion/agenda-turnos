import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '../auth/auth.decorators';
import type { AuthUser } from '../auth/auth.types';
import { NotificationsService } from '../notifications/notifications.service';
import { CancelAppointmentDto } from './appointments.dto';
import { BusinessClientsService } from './business-clients.service';
import { OwnerAppointmentsService } from './owner-appointments.service';
import { OwnerAppointmentsQueryDto, UpdateClientDto } from './owner.dto';

@Controller('businesses/:businessId/appointments')
export class OwnerAppointmentsController {
  constructor(
    private readonly appointments: OwnerAppointmentsService,
    private readonly notifications: NotificationsService,
  ) {}

  @Get()
  list(
    @CurrentUser() user: AuthUser,
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Query() query: OwnerAppointmentsQueryDto,
  ) {
    return this.appointments.list(user.id, businessId, query);
  }

  @HttpCode(HttpStatus.NO_CONTENT)
  @Post(':appointmentId/cancel')
  async cancel(
    @CurrentUser() user: AuthUser,
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Param('appointmentId', ParseUUIDPipe) appointmentId: string,
    @Body() dto: CancelAppointmentDto,
  ): Promise<void> {
    await this.appointments.cancel(user.id, businessId, appointmentId, dto.reason);
    void this.notifications.appointmentCancelled(appointmentId, 'OWNER');
  }

  @HttpCode(HttpStatus.OK)
  @Post(':appointmentId/complete')
  complete(
    @CurrentUser() user: AuthUser,
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Param('appointmentId', ParseUUIDPipe) appointmentId: string,
  ) {
    return this.appointments.complete(user.id, businessId, appointmentId);
  }

  @HttpCode(HttpStatus.OK)
  @Post(':appointmentId/no-show')
  noShow(
    @CurrentUser() user: AuthUser,
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Param('appointmentId', ParseUUIDPipe) appointmentId: string,
  ) {
    return this.appointments.noShow(user.id, businessId, appointmentId);
  }
}

@Controller('businesses/:businessId/clients')
export class BusinessClientsController {
  constructor(private readonly clients: BusinessClientsService) {}

  @Get()
  list(
    @CurrentUser() user: AuthUser,
    @Param('businessId', ParseUUIDPipe) businessId: string,
  ) {
    return this.clients.list(user.id, businessId);
  }

  @Patch(':clientUserId')
  update(
    @CurrentUser() user: AuthUser,
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Param('clientUserId', ParseUUIDPipe) clientUserId: string,
    @Body() dto: UpdateClientDto,
  ) {
    return this.clients.update(user.id, businessId, clientUserId, dto);
  }
}
