import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { IS_PUBLIC_KEY } from './auth.decorators';
import { firstHeader } from './auth.utils';
import type { AccessTokenPayload, HttpRequestLike } from './auth.types';

// Guarda global: toda ruta exige token de acceso salvo las marcadas con @Public().
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean | undefined>(
      IS_PUBLIC_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<HttpRequestLike>();
    const token = this.extractBearerToken(request);
    if (!token) {
      throw new UnauthorizedException('Falta el token de acceso');
    }

    try {
      const payload = await this.jwt.verifyAsync<AccessTokenPayload>(token, {
        algorithms: ['HS256'],
      });
      request.user = { id: payload.sub, isSuperAdmin: payload.sa === true };
    } catch {
      throw new UnauthorizedException('Token de acceso inválido o vencido');
    }
    return true;
  }

  private extractBearerToken(request: HttpRequestLike): string | undefined {
    const header = firstHeader(request.headers['authorization']);
    if (!header) return undefined;
    const [type, token] = header.split(' ');
    return type === 'Bearer' && token ? token : undefined;
  }
}

// Solo super administradores (úsala junto con la guarda global de arriba).
@Injectable()
export class SuperAdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<HttpRequestLike>();
    if (request.user?.isSuperAdmin !== true) {
      throw new ForbiddenException('Se requiere rol de super administrador');
    }
    return true;
  }
}

export const SuperAdminOnly = () => UseGuards(SuperAdminGuard);
