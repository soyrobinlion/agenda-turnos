import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { isUniqueViolation } from '../common/prisma-errors';
import { PrismaService } from '../prisma/prisma.service';
import { BusinessAccessService } from './business-access.service';
import {
  isReservedSlug,
  isValidTimeZone,
  slugify,
  subscriptionAllowsAccess,
} from './business.utils';
import type { CreateBusinessDto, UpdateBusinessDto } from './businesses.dto';

const DEFAULT_TIMEZONE = 'America/Bogota';
const DEFAULT_CURRENCY = 'COP';
const DEFAULT_PLAN_CODE = 'standard';
const TRIAL_DAYS = 7;
const MAX_OWNED_BUSINESSES = 1;
const SLUG_TAKEN = {
  code: 'SLUG_TAKEN',
  message: 'Ese enlace ya está en uso',
};

const BUSINESS_DETAIL_SELECT = {
  id: true,
  name: true,
  slug: true,
  description: true,
  phone: true,
  address: true,
  timezone: true,
  currency: true,
  slotIntervalMinutes: true,
  minNoticeMinutes: true,
  maxAdvanceDays: true,
  cancellationWindowMinutes: true,
  isActive: true,
  createdAt: true,
  subscription: {
    select: {
      status: true,
      trialDays: true,
      trialEndsAt: true,
      currentPeriodEnd: true,
      cancelAtPeriodEnd: true,
    },
  },
} as const;

@Injectable()
export class BusinessesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: BusinessAccessService,
  ) {}

  async create(userId: string, dto: CreateBusinessDto) {
    const timezone = dto.timezone ?? DEFAULT_TIMEZONE;
    if (!isValidTimeZone(timezone)) {
      throw new BadRequestException('Zona horaria inválida');
    }

    const owned = await this.prisma.businessMember.count({
      where: { userId, role: 'OWNER', isActive: true },
    });
    if (owned >= MAX_OWNED_BUSINESSES) {
      throw new ConflictException({
        code: 'BUSINESS_LIMIT',
        message: 'Ya tienes un negocio registrado',
      });
    }

    const plan = await this.prisma.plan.findUnique({
      where: { code: DEFAULT_PLAN_CODE },
    });
    if (!plan || !plan.isActive) {
      throw new InternalServerErrorException(
        'El plan de membresía no está configurado',
      );
    }

    const slug = await this.resolveSlug(dto);

    try {
      const business = await this.prisma.$transaction(async (tx) => {
        const created = await tx.business.create({
          data: {
            name: dto.name,
            slug,
            description: dto.description || null,
            phone: dto.phone || null,
            address: dto.address || null,
            timezone,
            currency: dto.currency ?? DEFAULT_CURRENCY,
          },
        });
        await tx.businessMember.create({
          data: { businessId: created.id, userId, role: 'OWNER' },
        });
        const now = new Date();
        await tx.subscription.create({
          data: {
            businessId: created.id,
            planId: plan.id,
            status: 'TRIALING',
            trialDays: TRIAL_DAYS,
            trialStartsAt: now,
            trialEndsAt: new Date(now.getTime() + TRIAL_DAYS * 86_400_000),
          },
        });
        return created;
      });
      return await this.getDetail(business.id);
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictException(SLUG_TAKEN);
      throw error;
    }
  }

  async listMine(userId: string) {
    const memberships = await this.prisma.businessMember.findMany({
      where: { userId, isActive: true },
      select: {
        role: true,
        business: {
          select: {
            id: true,
            name: true,
            slug: true,
            isActive: true,
            subscription: {
              select: {
                status: true,
                trialEndsAt: true,
                currentPeriodEnd: true,
              },
            },
          },
        },
      },
    });

    return memberships.map((membership) => ({
      id: membership.business.id,
      name: membership.business.name,
      slug: membership.business.slug,
      isActive: membership.business.isActive,
      role: membership.role,
      subscription: membership.business.subscription
        ? {
            ...membership.business.subscription,
            hasAccess: subscriptionAllowsAccess(
              membership.business.subscription,
            ),
          }
        : null,
    }));
  }

  async detail(userId: string, businessId: string) {
    await this.access.requireOwner(userId, businessId);
    return this.getDetail(businessId);
  }

  async update(userId: string, businessId: string, dto: UpdateBusinessDto) {
    await this.access.requireOwner(userId, businessId);
    if (dto.timezone !== undefined && !isValidTimeZone(dto.timezone)) {
      throw new BadRequestException('Zona horaria inválida');
    }

    await this.prisma.business.update({
      where: { id: businessId },
      data: {
        name: dto.name,
        description:
          dto.description === undefined ? undefined : dto.description || null,
        phone: dto.phone === undefined ? undefined : dto.phone || null,
        address: dto.address === undefined ? undefined : dto.address || null,
        timezone: dto.timezone,
        currency: dto.currency,
        slotIntervalMinutes: dto.slotIntervalMinutes,
        minNoticeMinutes: dto.minNoticeMinutes,
        maxAdvanceDays: dto.maxAdvanceDays,
        cancellationWindowMinutes: dto.cancellationWindowMinutes,
      },
    });
    return this.getDetail(businessId);
  }

  // Datos públicos para la página de reservas (enlace o QR).
  async publicBySlug(slug: string) {
    const business = await this.prisma.business.findUnique({
      where: { slug },
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        phone: true,
        address: true,
        timezone: true,
        currency: true,
        slotIntervalMinutes: true,
        minNoticeMinutes: true,
        maxAdvanceDays: true,
        cancellationWindowMinutes: true,
        isActive: true,
        services: {
          where: { isActive: true },
          orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
          select: {
            id: true,
            name: true,
            description: true,
            durationMinutes: true,
            price: true,
          },
        },
        subscription: {
          select: { status: true, trialEndsAt: true, currentPeriodEnd: true },
        },
      },
    });
    if (!business || !business.isActive) {
      throw new NotFoundException('Negocio no encontrado');
    }

    return {
      id: business.id,
      name: business.name,
      slug: business.slug,
      description: business.description,
      phone: business.phone,
      address: business.address,
      timezone: business.timezone,
      currency: business.currency,
      slotIntervalMinutes: business.slotIntervalMinutes,
      minNoticeMinutes: business.minNoticeMinutes,
      maxAdvanceDays: business.maxAdvanceDays,
      cancellationWindowMinutes: business.cancellationWindowMinutes,
      services: business.services,
      isAcceptingBookings: subscriptionAllowsAccess(business.subscription),
    };
  }

  private async getDetail(businessId: string) {
    const business = await this.prisma.business.findUnique({
      where: { id: businessId },
      select: BUSINESS_DETAIL_SELECT,
    });
    if (!business) throw new NotFoundException('Negocio no encontrado');
    return {
      ...business,
      hasAccess: subscriptionAllowsAccess(business.subscription),
    };
  }

  private async resolveSlug(dto: CreateBusinessDto): Promise<string> {
    if (dto.slug) {
      if (isReservedSlug(dto.slug) || (await this.slugExists(dto.slug))) {
        throw new ConflictException(SLUG_TAKEN);
      }
      return dto.slug;
    }

    const base = slugify(dto.name);
    if (!(await this.slugExists(base))) return base;
    for (let attempt = 0; attempt < 5; attempt++) {
      const candidate = `${base}-${randomBytes(2).toString('hex')}`;
      if (!(await this.slugExists(candidate))) return candidate;
    }
    throw new ConflictException(SLUG_TAKEN);
  }

  private async slugExists(slug: string): Promise<boolean> {
    return (await this.prisma.business.count({ where: { slug } })) > 0;
  }
}
