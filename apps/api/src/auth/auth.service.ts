import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EmailService } from '../email/email.service';
import { PrismaService } from '../prisma/prisma.service';
import type {
  ChangePasswordDto,
  LoginDto,
  RegisterDto,
  ResetPasswordDto,
} from './auth.dto';
import type { TokenPair } from './auth.types';
import { asBoolean } from './auth.utils';
import { PasswordService } from './password.service';
import { OneTimeTokenService, SessionService } from './tokens.service';

const MESSAGES = {
  registered: 'Revisa tu correo para verificar tu cuenta.',
  resent: 'Si la cuenta existe y falta verificarla, recibirás un nuevo correo.',
  resetRequested:
    'Si el correo existe, recibirás instrucciones para restablecer tu contraseña.',
  invalidLink: 'El enlace es inválido o ya venció',
  badCredentials: 'Correo o contraseña incorrectos',
  invalidSession: 'Sesión inválida o vencida',
};

const VERIFY_TTL_MINUTES = 24 * 60;
const RESET_TTL_MINUTES = 60;

export interface RequestMeta {
  ip?: string;
  userAgent?: string;
}

export interface PublicUser {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  isSuperAdmin: boolean;
  emailVerifiedAt: Date | null;
}

function toPublicUser(user: PublicUser): PublicUser {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    phone: user.phone,
    isSuperAdmin: user.isSuperAdmin,
    emailVerifiedAt: user.emailVerifiedAt,
  };
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === 'P2002'
  );
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly passwords: PasswordService,
    private readonly sessions: SessionService,
    private readonly oneTimeTokens: OneTimeTokenService,
    private readonly email: EmailService,
  ) {}

  // Registro. La respuesta es la misma exista o no el correo, para no revelar
  // qué correos están registrados.
  async register(
    dto: RegisterDto,
    meta: RequestMeta,
  ): Promise<{ message: string }> {
    const existing = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });
    if (existing) {
      await this.notifyExistingAccount(existing);
      return { message: MESSAGES.registered };
    }

    const passwordHash = await this.passwords.hash(dto.password);
    const storeIp = asBoolean(this.config.get('LEGAL_STORE_IP'), false);
    const userAgent = meta.userAgent?.slice(0, 255) ?? null;

    try {
      const { user, token } = await this.prisma.$transaction(async (tx) => {
        const created = await tx.user.create({
          data: {
            email: dto.email,
            passwordHash,
            fullName: dto.fullName,
            phone: dto.phone ?? null,
          },
        });
        await tx.legalAcceptance.createMany({
          data: [
            {
              userId: created.id,
              documentType: 'TERMS',
              version: String(this.config.get('LEGAL_TERMS_VERSION')),
              ipAddress: storeIp ? (meta.ip ?? null) : null,
              userAgent,
            },
            {
              userId: created.id,
              documentType: 'PRIVACY',
              version: String(this.config.get('LEGAL_PRIVACY_VERSION')),
              ipAddress: storeIp ? (meta.ip ?? null) : null,
              userAgent,
            },
          ],
        });
        const verifyToken = await this.oneTimeTokens.issue(
          created.id,
          'VERIFY_EMAIL',
          VERIFY_TTL_MINUTES,
          tx,
        );
        return { user: created, token: verifyToken };
      });
      void this.email.sendVerificationEmail(user.email, user.fullName, token);
    } catch (error) {
      // Otro registro con el mismo correo se completó al mismo tiempo.
      if (!isUniqueViolation(error)) throw error;
    }

    return { message: MESSAGES.registered };
  }

  async verifyEmail(token: string): Promise<{ message: string }> {
    const userId = await this.oneTimeTokens.consume(token, 'VERIFY_EMAIL');
    if (!userId) throw new BadRequestException(MESSAGES.invalidLink);

    await this.prisma.user.updateMany({
      where: { id: userId, emailVerifiedAt: null },
      data: { emailVerifiedAt: new Date() },
    });
    return { message: 'Correo verificado. Ya puedes iniciar sesión.' };
  }

  async resendVerification(email: string): Promise<{ message: string }> {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (user && user.isActive && !user.emailVerifiedAt) {
      await this.oneTimeTokens.invalidatePending(user.id, 'VERIFY_EMAIL');
      const token = await this.oneTimeTokens.issue(
        user.id,
        'VERIFY_EMAIL',
        VERIFY_TTL_MINUTES,
      );
      void this.email.sendVerificationEmail(user.email, user.fullName, token);
    }
    return { message: MESSAGES.resent };
  }

  async login(dto: LoginDto): Promise<TokenPair & { user: PublicUser }> {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });

    if (!user || !user.isActive) {
      // Gasta el mismo tiempo que un intento real.
      await this.passwords.verifyDummy(dto.password);
      throw new UnauthorizedException(MESSAGES.badCredentials);
    }

    const valid = await this.passwords.verify(user.passwordHash, dto.password);
    if (!valid) throw new UnauthorizedException(MESSAGES.badCredentials);

    const requireVerified = asBoolean(
      this.config.get('AUTH_REQUIRE_VERIFIED_EMAIL'),
      true,
    );
    if (requireVerified && !user.emailVerifiedAt) {
      throw new ForbiddenException({
        code: 'EMAIL_NOT_VERIFIED',
        message: 'Verifica tu correo para iniciar sesión',
      });
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });
    const tokens = await this.sessions.issueTokens({
      id: user.id,
      isSuperAdmin: user.isSuperAdmin,
    });
    return { ...tokens, user: toPublicUser(user) };
  }

  async refresh(refreshToken: string): Promise<TokenPair> {
    const tokens = await this.sessions.rotate(refreshToken);
    if (!tokens) throw new UnauthorizedException(MESSAGES.invalidSession);
    return tokens;
  }

  async logout(refreshToken: string): Promise<void> {
    await this.sessions.revoke(refreshToken);
  }

  async logoutAll(userId: string): Promise<void> {
    await this.sessions.revokeAllForUser(userId);
  }

  async forgotPassword(email: string): Promise<{ message: string }> {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (user && user.isActive) {
      await this.oneTimeTokens.invalidatePending(user.id, 'RESET_PASSWORD');
      const token = await this.oneTimeTokens.issue(
        user.id,
        'RESET_PASSWORD',
        RESET_TTL_MINUTES,
      );
      void this.email.sendPasswordResetEmail(user.email, user.fullName, token);
    }
    return { message: MESSAGES.resetRequested };
  }

  async resetPassword(dto: ResetPasswordDto): Promise<{ message: string }> {
    const userId = await this.oneTimeTokens.consume(
      dto.token,
      'RESET_PASSWORD',
    );
    if (!userId) throw new BadRequestException(MESSAGES.invalidLink);

    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.isActive) {
      throw new BadRequestException(MESSAGES.invalidLink);
    }

    const passwordHash = await this.passwords.hash(dto.newPassword);
    await this.prisma.user.update({
      where: { id: userId },
      // Restablecer por correo también prueba que el correo es suyo.
      data: { passwordHash, emailVerifiedAt: user.emailVerifiedAt ?? new Date() },
    });
    await this.sessions.revokeAllForUser(userId);
    void this.email.sendPasswordChangedEmail(user.email, user.fullName);
    return {
      message: 'Contraseña actualizada. Inicia sesión con la nueva contraseña.',
    };
  }

  async changePassword(userId: string, dto: ChangePasswordDto): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.isActive) {
      throw new UnauthorizedException(MESSAGES.invalidSession);
    }

    const valid = await this.passwords.verify(
      user.passwordHash,
      dto.currentPassword,
    );
    if (!valid) {
      throw new BadRequestException({
        code: 'WRONG_PASSWORD',
        message: 'La contraseña actual es incorrecta',
      });
    }

    const passwordHash = await this.passwords.hash(dto.newPassword);
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash },
    });
    await this.sessions.revokeAllForUser(userId);
    void this.email.sendPasswordChangedEmail(user.email, user.fullName);
  }

  async me(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        fullName: true,
        phone: true,
        isSuperAdmin: true,
        emailVerifiedAt: true,
        createdAt: true,
        memberships: {
          where: { isActive: true },
          select: { businessId: true, role: true },
        },
      },
    });
    if (!user) throw new UnauthorizedException(MESSAGES.invalidSession);
    return user;
  }

  private async notifyExistingAccount(user: {
    id: string;
    email: string;
    fullName: string;
    emailVerifiedAt: Date | null;
    isActive: boolean;
  }): Promise<void> {
    if (!user.isActive) return;
    if (!user.emailVerifiedAt) {
      await this.oneTimeTokens.invalidatePending(user.id, 'VERIFY_EMAIL');
      const token = await this.oneTimeTokens.issue(
        user.id,
        'VERIFY_EMAIL',
        VERIFY_TTL_MINUTES,
      );
      void this.email.sendVerificationEmail(user.email, user.fullName, token);
    } else {
      void this.email.sendAccountExistsEmail(user.email, user.fullName);
    }
  }
}
