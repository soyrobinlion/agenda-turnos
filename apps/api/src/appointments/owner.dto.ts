import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsISO8601,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

const OFFSET_REGEX = /(Z|[+-]\d{2}:\d{2})$/;
const DATE_MESSAGE =
  'Fecha inválida. Usa el formato ISO con zona horaria, por ejemplo 2027-01-05T00:00:00-05:00';
const STATUSES = ['PENDING', 'CONFIRMED', 'CANCELLED', 'COMPLETED', 'NO_SHOW'];

export class OwnerAppointmentsQueryDto {
  @IsOptional()
  @IsISO8601({ strict: true }, { message: DATE_MESSAGE })
  @Matches(OFFSET_REGEX, { message: DATE_MESSAGE })
  from?: string;

  @IsOptional()
  @IsISO8601({ strict: true }, { message: DATE_MESSAGE })
  @Matches(OFFSET_REGEX, { message: DATE_MESSAGE })
  to?: string;

  @IsOptional()
  @IsIn(STATUSES, { message: `status debe ser uno de: ${STATUSES.join(', ')}` })
  status?: 'PENDING' | 'CONFIRMED' | 'CANCELLED' | 'COMPLETED' | 'NO_SHOW';
}

export class UpdateClientDto {
  @IsOptional()
  @IsBoolean()
  isBlocked?: boolean;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(500)
  ownerNotes?: string;
}
