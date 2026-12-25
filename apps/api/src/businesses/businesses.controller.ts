import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser, Public } from '../auth/auth.decorators';
import type { AuthUser } from '../auth/auth.types';
import { perMinute } from '../common/throttle';
import { CreateBusinessDto, UpdateBusinessDto } from './businesses.dto';
import { BusinessesService } from './businesses.service';

@Controller('businesses')
export class BusinessesController {
  constructor(private readonly businesses: BusinessesService) {}

  @Throttle(perMinute(5))
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateBusinessDto) {
    return this.businesses.create(user.id, dto);
  }

  // Debe ir antes de ":businessId" para que "mine" no se tome como un id.
  @Get('mine')
  listMine(@CurrentUser() user: AuthUser) {
    return this.businesses.listMine(user.id);
  }

  @Get(':businessId')
  detail(
    @CurrentUser() user: AuthUser,
    @Param('businessId', ParseUUIDPipe) businessId: string,
  ) {
    return this.businesses.detail(user.id, businessId);
  }

  @Patch(':businessId')
  update(
    @CurrentUser() user: AuthUser,
    @Param('businessId', ParseUUIDPipe) businessId: string,
    @Body() dto: UpdateBusinessDto,
  ) {
    return this.businesses.update(user.id, businessId, dto);
  }
}

// Página de reservas: no exige iniciar sesión.
@Controller('public/businesses')
export class PublicBusinessesController {
  constructor(private readonly businesses: BusinessesService) {}

  @Public()
  @Throttle(perMinute(60))
  @Get(':slug')
  bySlug(@Param('slug') slug: string) {
    return this.businesses.publicBySlug(slug);
  }
}
