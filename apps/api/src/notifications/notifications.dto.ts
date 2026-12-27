import { IsIn, IsString, Matches } from 'class-validator';
import { EXPO_TOKEN_REGEX } from './push.providers';

const TOKEN_MESSAGE = 'Token de notificaciones inválido';

export class RegisterDeviceDto {
  @IsString()
  @Matches(EXPO_TOKEN_REGEX, { message: TOKEN_MESSAGE })
  token!: string;

  @IsIn(['IOS', 'ANDROID'], { message: 'platform debe ser IOS o ANDROID' })
  platform!: 'IOS' | 'ANDROID';
}

export class UnregisterDeviceDto {
  @IsString()
  @Matches(EXPO_TOKEN_REGEX, { message: TOKEN_MESSAGE })
  token!: string;
}
