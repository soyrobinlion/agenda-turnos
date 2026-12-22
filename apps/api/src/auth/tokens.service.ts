import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service';
import type { AccessTokenPayload, AuthUser, TokenPair } from './auth.types';
import { generateToken, minutesFromNow, sha256 } from './auth.utils';

export type OneTimeTokenType = 'VERIFY_EMAIL' | 'RESET_PASSWORD';
type AuthTokenDb = Pick<PrismaService, 'authToken'>;

// Sesiones: token de acceso (JWT corto) + token de renovación (opaco, en base de
// datos solo se guarda su huella SHA-256).
@Injectable()
export class SessionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  async issueTokens(user: AuthUser): Promise<TokenPair> {
    const payload: AccessTokenPayload = { sub: user.id, sa: user.isSuperAdmin };
    const accessToken = await this.jwt.signAsync(payload);

    const refreshToken = generateToken(48);
    const days = Number(this.config.get('REFRESH_TOKEN_TTL_DAYS') ?? 30);
    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: sha256(refreshToken),
        expiresAt: minutesFromNow(days * 24 * 60),
      },
    });

    return {
      accessToken,
      refreshToken,
      expiresIn: Number(this.config.get('JWT_ACCESS_TTL_SECONDS') ?? 900),
    };
  }

  // Cambia un token de renovación por un par nuevo. Cada token sirve una sola vez.
  async rotate(refreshToken: string): Promise<TokenPair | null> {
    const record = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: sha256(refreshToken) },
      include: {
        user: { select: { id: true, isSuperAdmin: true, isActive: true } },
      },
    });
    if (!record) return null;

    if (record.revokedAt) {
      // Un token ya usado reaparece: posible robo. Se cierran todas las sesiones.
      await this.revokeAllForUser(record.userId);
      return null;
    }
    if (record.expiresAt <= new Date() || !record.user.isActive) return null;

    const claimed = await this.prisma.refreshToken.updateMany({
      where: { id: record.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (claimed.count === 0) {
      // Otra petición lo usó al mismo tiempo.
      await this.revokeAllForUser(record.userId);
      return null;
    }

    return this.issueTokens({
      id: record.user.id,
      isSuperAdmin: record.user.isSuperAdmin,
    });
  }

  async revoke(refreshToken: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash: sha256(refreshToken), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async revokeAllForUser(userId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
}

// Tokens de un solo uso: verificar correo y restablecer contraseña.
@Injectable()
export class OneTimeTokenService {
  constructor(private readonly prisma: PrismaService) {}

  async issue(
    userId: string,
    type: OneTimeTokenType,
    ttlMinutes: number,
    db: AuthTokenDb = this.prisma,
  ): Promise<string> {
    const token = generateToken();
    await db.authToken.create({
      data: {
        userId,
        type,
        tokenHash: sha256(token),
        expiresAt: minutesFromNow(ttlMinutes),
      },
    });
    return token;
  }

  // Anula los tokens pendientes del mismo tipo antes de emitir uno nuevo.
  async invalidatePending(
    userId: string,
    type: OneTimeTokenType,
  ): Promise<void> {
    await this.prisma.authToken.updateMany({
      where: { userId, type, usedAt: null },
      data: { usedAt: new Date() },
    });
  }

  // Devuelve el id del usuario si el token es válido y lo marca como usado.
  async consume(token: string, type: OneTimeTokenType): Promise<string | null> {
    const record = await this.prisma.authToken.findUnique({
      where: { tokenHash: sha256(token) },
    });
    if (
      !record ||
      record.type !== type ||
      record.usedAt !== null ||
      record.expiresAt <= new Date()
    ) {
      return null;
    }
    const claimed = await this.prisma.authToken.updateMany({
      where: { id: record.id, usedAt: null },
      data: { usedAt: new Date() },
    });
    return claimed.count === 1 ? record.userId : null;
  }
}
