import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { TIME_END_REGEX, TIME_START_REGEX } from './schedule.utils';

const OFFSET_REGEX = /(Z|[+-]\d{2}:\d{2})$/;
const DATE_MESSAGE =
  'Fecha inválida. Usa el formato ISO con zona horaria, por ejemplo 2027-01-04T08:00:00-05:00';

export class WorkingIntervalDto {
  @IsInt()
  @Min(0)
  @Max(6)
  dayOfWeek!: number; // 0 = domingo ... 6 = sábado

  @Matches(TIME_START_REGEX, {
    message: 'La hora de inicio debe tener el formato HH:mm (00:00 a 23:59)',
  })
  start!: string;

  @Matches(TIME_END_REGEX, {
    message: 'La hora de fin debe tener el formato HH:mm (hasta 24:00)',
  })
  end!: string;
}

export class SetWorkingHoursDto {
  @IsArray()
  @ArrayMaxSize(35)
  @ValidateNested({ each: true })
  @Type(() => WorkingIntervalDto)
  intervals!: WorkingIntervalDto[];
}

export class CreateTimeOffDto {
  @IsISO8601({ strict: true }, { message: DATE_MESSAGE })
  @Matches(OFFSET_REGEX, { message: DATE_MESSAGE })
  startsAt!: string;

  @IsISO8601({ strict: true }, { message: DATE_MESSAGE })
  @Matches(OFFSET_REGEX, { message: DATE_MESSAGE })
  endsAt!: string;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(200)
  reason?: string;
}

export class ListTimeOffQueryDto {
  @IsOptional()
  @IsISO8601({ strict: true }, { message: DATE_MESSAGE })
  @Matches(OFFSET_REGEX, { message: DATE_MESSAGE })
  from?: string;

  @IsOptional()
  @IsISO8601({ strict: true }, { message: DATE_MESSAGE })
  @Matches(OFFSET_REGEX, { message: DATE_MESSAGE })
  to?: string;
}
