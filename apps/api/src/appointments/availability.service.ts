import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DateTime } from 'luxon';
import { subscriptionAllowsAccess } from '../businesses/business.utils';
import { PrismaService } from '../prisma/prisma.service';
import { generateSlots, type Slot } from './slots';

export type Bookable = Awaited<ReturnType<AvailabilityService['loadBookable']>>;

@Injectable()
export class AvailabilityService {
  constructor(private readonly prisma: PrismaService) {}

  // Carga el negocio, el servicio y quien atiende. Lanza 404 si algo no existe.
  async loadBookable(where: { id: string } | { slug: string }, serviceId: string) {
    const business = await this.prisma.business.findUnique({
      where,
      select: {
        id: true,
        isActive: true,
        timezone: true,
        slotIntervalMinutes: true,
        minNoticeMinutes: true,
        maxAdvanceDays: true,
        subscription: {
          select: { status: true, trialEndsAt: true, currentPeriodEnd: true },
        },
        services: {
          where: { id: serviceId, isActive: true },
          select: { id: true, name: true, price: true, durationMinutes: true },
        },
        members: {
          where: { role: 'OWNER', isActive: true },
          select: { id: true },
          take: 1,
        },
      },
    });
    if (!business || !business.isActive) {
      throw new NotFoundException('Negocio no encontrado');
    }
    const service = business.services[0];
    if (!service) throw new NotFoundException('Servicio no encontrado');
    const member = business.members[0];
    if (!member) throw new NotFoundException('Negocio no encontrado');

    return {
      business,
      service,
      member,
      accepting: subscriptionAllowsAccess(business.subscription),
    };
  }

  // Horarios libres de un servicio en una fecha local del negocio.
  async slotsFor(context: Bookable, date: string): Promise<Slot[]> {
    const { business, service, member } = context;
    const dayStart = DateTime.fromISO(date, { zone: business.timezone }).startOf(
      'day',
    );
    if (!dayStart.isValid) return [];
    const windowStart = dayStart.toJSDate();
    const windowEnd = dayStart.plus({ days: 1 }).toJSDate();

    const [intervals, timeOff, appointments] = await Promise.all([
      this.prisma.workingHours.findMany({ where: { memberId: member.id } }),
      this.prisma.timeOff.findMany({
        where: {
          memberId: member.id,
          startsAt: { lt: windowEnd },
          endsAt: { gt: windowStart },
        },
        select: { startsAt: true, endsAt: true },
      }),
      this.prisma.appointment.findMany({
        where: {
          providerId: member.id,
          status: { in: ['PENDING', 'CONFIRMED'] },
          startsAt: { lt: windowEnd },
          endsAt: { gt: windowStart },
        },
        select: { startsAt: true, endsAt: true },
      }),
    ]);

    return generateSlots({
      timeZone: business.timezone,
      date,
      intervals: intervals.map((row) => ({
        dayOfWeek: row.dayOfWeek,
        startMinute: row.startMinute,
        endMinute: row.endMinute,
      })),
      durationMinutes: service.durationMinutes,
      slotIntervalMinutes: business.slotIntervalMinutes,
      busy: [...timeOff, ...appointments].map((range) => ({
        start: range.startsAt,
        end: range.endsAt,
      })),
      now: new Date(),
      minNoticeMinutes: business.minNoticeMinutes,
      maxAdvanceDays: business.maxAdvanceDays,
    });
  }

  // Ruta pública: lo que ve un cliente al elegir horario.
  async publicSlots(slug: string, serviceId: string, date: string) {
    const context = await this.loadBookable({ slug }, serviceId);
    const timeZone = context.business.timezone;
    if (!DateTime.fromISO(date, { zone: timeZone }).isValid) {
      throw new BadRequestException('Fecha inválida');
    }

    const summary = {
      date,
      timezone: timeZone,
      durationMinutes: context.service.durationMinutes,
      isAcceptingBookings: context.accepting,
    };
    if (!context.accepting) return { ...summary, slots: [] };

    const slots = await this.slotsFor(context, date);
    return {
      ...summary,
      slots: slots.map((slot) => {
        const start = DateTime.fromJSDate(slot.start, { zone: timeZone });
        const end = DateTime.fromJSDate(slot.end, { zone: timeZone });
        return {
          startsAt: start.toISO() ?? slot.start.toISOString(),
          endsAt: end.toISO() ?? slot.end.toISOString(),
          time: start.toFormat('HH:mm'),
        };
      }),
    };
  }
}
