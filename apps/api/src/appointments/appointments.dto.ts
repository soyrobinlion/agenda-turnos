import { Transform } from 'class-transformer';
import {
  IsIn,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';

const OFFSET_REGEX = /(Z|[+-]\d{2}:\d{2})$/;
const DATE_MESSAGE =
  'Fecha inválida. Usa el formato ISO con zona horaria, por ejemplo 2027-01-05T09:00:00-05:00';

const trimText = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class AvailabilityQueryDto {
  @IsUUID()
  serviceId!: string;

  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'La fecha debe tener el formato AAAA-MM-DD',
  })
  date!: string;
}

export class CreateAppointmentDto {
  @IsUUID()
  businessId!: string;

  @IsUUID()
  serviceId!: string;

  @IsISO8601({ strict: true }, { message: DATE_MESSAGE })
  @Matches(OFFSET_REGEX, { message: DATE_MESSAGE })
  startsAt!: string;

  @IsOptional()
  @Transform(trimText)
  @IsString()
  @MaxLength(300)
  notes?: string;
}

export class CancelAppointmentDto {
  @IsOptional()
  @Transform(trimText)
  @IsString()
  @MaxLength(200)
  reason?: string;
}

export class MyAppointmentsQueryDto {
  @IsOptional()
  @IsIn(['upcoming', 'past'], {
    message: 'scope debe ser upcoming o past',
  })
  scope?: 'upcoming' | 'past';
}
