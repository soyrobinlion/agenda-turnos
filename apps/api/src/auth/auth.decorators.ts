import {
  createParamDecorator,
  ExecutionContext,
  SetMetadata,
} from '@nestjs/common';
import type { AuthUser, HttpRequestLike } from './auth.types';

export const IS_PUBLIC_KEY = 'isPublic';

// Marca una ruta como pública (no exige token de acceso).
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

// Entrega el usuario autenticado: @CurrentUser() user: AuthUser
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthUser | undefined =>
    context.switchToHttp().getRequest<HttpRequestLike>().user,
);
