import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../auth/auth.decorators';
import type { AuthUser } from '../auth/auth.types';
import { perMinute } from '../common/throttle';
import { DevicesService } from './devices.service';
import { RegisterDeviceDto, UnregisterDeviceDto } from './notifications.dto';

@Controller('devices')
export class DevicesController {
  constructor(private readonly devices: DevicesService) {}

  // La app llama aquí al iniciar sesión, con el token que entrega Expo.
  @Throttle(perMinute(20))
  @HttpCode(HttpStatus.NO_CONTENT)
  @Post()
  async register(
    @CurrentUser() user: AuthUser,
    @Body() dto: RegisterDeviceDto,
  ): Promise<void> {
    await this.devices.register(user.id, dto);
  }

  // La app llama aquí al cerrar sesión.
  @Throttle(perMinute(20))
  @HttpCode(HttpStatus.NO_CONTENT)
  @Post('unregister')
  async unregister(
    @CurrentUser() user: AuthUser,
    @Body() dto: UnregisterDeviceDto,
  ): Promise<void> {
    await this.devices.unregister(user.id, dto.token);
  }
}
