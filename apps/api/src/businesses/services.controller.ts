import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { CurrentUser } from '../auth/auth.decorators';
import type { AuthUser } from '../auth/auth.types';
import { CreateServiceDto, UpdateServiceDto } from './businesses.dto';
import { ServicesService } from './services.service';

@Controller('businesses/:businessId/services')
export class ServicesController {
  constructor(private readonly services: ServicesService) {}

  @Get()
  list(
    @CurrentUser() user: AuthUser,
    @Param('businessId', ParseUUIDPipe) businessId: string,
  ) {
    return this.services.list(user.id, businessId);
  }

  @Post()
  create(
    @CurrentUser() user: AuthUser,
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Body() dto: CreateServiceDto,
  ) {
    return this.services.create(user.id, businessId, dto);
  }

  @Patch(':serviceId')
  update(
    @CurrentUser() user: AuthUser,
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Param('serviceId', ParseUUIDPipe) serviceId: string,
    @Body() dto: UpdateServiceDto,
  ) {
    return this.services.update(user.id, businessId, serviceId, dto);
  }

  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete(':serviceId')
  async remove(
    @CurrentUser() user: AuthUser,
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Param('serviceId', ParseUUIDPipe) serviceId: string,
  ): Promise<void> {
    await this.services.deactivate(user.id, businessId, serviceId);
  }
}
