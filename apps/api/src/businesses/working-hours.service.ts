import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { BusinessAccessService } from './business-access.service';
import type { SetWorkingHoursDto } from './schedule.dto';
import {
  findScheduleError,
  formatMinutes,
  parseTime,
} from './schedule.utils';

@Injectable()
export class WorkingHoursService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: BusinessAccessService,
  ) {}

  async get(userId: string, businessId: string) {
    const member = await this.access.requireOwner(userId, businessId);
    return this.read(member.id);
  }

  // Reemplaza la semana completa de forma atómica.
  async replace(userId: string, businessId: string, dto: SetWorkingHoursDto) {
    const member = await this.access.requireOwnerWithAccess(userId, businessId);

    const intervals = dto.intervals.map((item) => ({
      dayOfWeek: item.dayOfWeek,
      startMinute: parseTime(item.start),
      endMinute: parseTime(item.end),
    }));
    const error = findScheduleError(intervals);
    if (error) throw new BadRequestException(error);

    await this.prisma.$transaction([
      this.prisma.workingHours.deleteMany({ where: { memberId: member.id } }),
      this.prisma.workingHours.createMany({
        data: intervals.map((interval) => ({
          businessId,
          memberId: member.id,
          ...interval,
        })),
      }),
    ]);
    return this.read(member.id);
  }

  private async read(memberId: string) {
    const rows = await this.prisma.workingHours.findMany({
      where: { memberId },
      orderBy: [{ dayOfWeek: 'asc' }, { startMinute: 'asc' }],
    });
    return {
      intervals: rows.map((row) => ({
        dayOfWeek: row.dayOfWeek,
        start: formatMinutes(row.startMinute),
        end: formatMinutes(row.endMinute),
      })),
    };
  }
}
