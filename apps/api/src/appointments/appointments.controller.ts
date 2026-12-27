import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser, Public } from '../auth/auth.decorators';
import type { AuthUser } from '../auth/auth.types';
import { perMinute } from '../common/throttle';
import { NotificationsService } from '../notifications/notifications.service';
import {
  AvailabilityQueryDto,
  CancelAppointmentDto,
  CreateAppointmentDto,
  MyAppointmentsQueryDto,
} from './appointments.dto';
import { AppointmentsService } from './appointments.service';
import { AvailabilityService } from './availability.service';

// Horarios libres: no exige iniciar sesión (lo ve quien abre el enlace o el QR).
@Controller('public/businesses/:slug/availability')
export class PublicAvailabilityController {
  constructor(private readonly availability: AvailabilityService) {}

  @Public()
  @Throttle(perMinute(60))
  @Get()
  slots(@Param('slug') slug: string, @Query() query: AvailabilityQueryDto) {
    return this.availability.publicSlots(slug, query.serviceId, query.date);
  }
}

@Controller('appointments')
export class AppointmentsController {
  constructor(
    private readonly appointments: AppointmentsService,
    private readonly notifications: NotificationsService,
  ) {}

  @Throttle(perMinute(10))
  @Post()
  async book(@CurrentUser() user: AuthUser, @Body() dto: CreateAppointmentDto) {
    const appointment = await this.appointments.book(user.id, dto);
    void this.notifications.appointmentBooked(appointment.id);
    return appointment;
  }

  @Get('mine')
  mine(@CurrentUser() user: AuthUser, @Query() query: MyAppointmentsQueryDto) {
    return this.appointments.mine(user.id, query.scope);
  }

  @HttpCode(HttpStatus.NO_CONTENT)
  @Post(':appointmentId/cancel')
  async cancel(
    @CurrentUser() user: AuthUser,
    @Param('appointmentId', ParseUUIDPipe) appointmentId: string,
    @Body() dto: CancelAppointmentDto,
  ): Promise<void> {
    await this.appointments.cancel(user.id, appointmentId, dto.reason);
    void this.notifications.appointmentCancelled(appointmentId, 'CLIENT');
  }
}
