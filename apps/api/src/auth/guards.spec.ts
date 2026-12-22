import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Public } from './auth.decorators';
import type { HttpRequestLike } from './auth.types';
import { JwtAuthGuard } from './guards';

class DemoController {
  @Public()
  open(): string {
    return 'abierta';
  }

  secured(): string {
    return 'protegida';
  }
}

describe('JwtAuthGuard', () => {
  const jwt = new JwtService({
    secret: 'secreto-de-prueba-con-mas-de-32-caracteres',
  });
  const guard = new JwtAuthGuard(jwt, new Reflector());

  function contextFor(
    handler: () => string,
    headers: Record<string, string> = {},
  ) {
    const request: HttpRequestLike = { headers };
    const context = {
      getHandler: () => handler,
      getClass: () => DemoController,
      switchToHttp: () => ({ getRequest: () => request }),
    } as unknown as ExecutionContext;
    return { context, request };
  }

  it('deja pasar las rutas públicas sin token', async () => {
    const { context } = contextFor(DemoController.prototype.open);
    await expect(guard.canActivate(context)).resolves.toBe(true);
  });

  it('rechaza una ruta protegida si falta el token', async () => {
    const { context } = contextFor(DemoController.prototype.secured);
    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('rechaza un token inválido', async () => {
    const { context } = contextFor(DemoController.prototype.secured, {
      authorization: 'Bearer token-falso',
    });
    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('acepta un token válido y deja al usuario en la petición', async () => {
    const token = await jwt.signAsync({ sub: 'usuario-1', sa: true });
    const { context, request } = contextFor(
      DemoController.prototype.secured,
      { authorization: `Bearer ${token}` },
    );
    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(request.user).toEqual({ id: 'usuario-1', isSuperAdmin: true });
  });
});
