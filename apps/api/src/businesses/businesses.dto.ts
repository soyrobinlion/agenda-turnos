import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

const trimText = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const PHONE_REGEX = /^([0-9+()\-\s]{7,20})?$/;
const PHONE_MESSAGE = 'Teléfono inválido';
const CURRENCY_REGEX = /^[A-Z]{3}$/;
const CURRENCY_MESSAGE =
  'La moneda debe ser un código de 3 letras mayúsculas, como COP';

export class CreateBusinessDto {
  @Transform(trimText)
  @IsString()
  @MinLength(2, { message: 'El nombre es demasiado corto' })
  @MaxLength(80, { message: 'El nombre es demasiado largo' })
  name!: string;

  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(40)
  @Matches(SLUG_REGEX, {
    message: 'El enlace solo admite minúsculas, números y guiones',
  })
  slug?: string;

  @IsOptional()
  @Transform(trimText)
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsOptional()
  @Transform(trimText)
  @Matches(PHONE_REGEX, { message: PHONE_MESSAGE })
  phone?: string;

  @IsOptional()
  @Transform(trimText)
  @IsString()
  @MaxLength(200)
  address?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  timezone?: string;

  @IsOptional()
  @Matches(CURRENCY_REGEX, { message: CURRENCY_MESSAGE })
  currency?: string;
}

export class UpdateBusinessDto {
  @IsOptional()
  @Transform(trimText)
  @IsString()
  @MinLength(2, { message: 'El nombre es demasiado corto' })
  @MaxLength(80, { message: 'El nombre es demasiado largo' })
  name?: string;

  @IsOptional()
  @Transform(trimText)
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsOptional()
  @Transform(trimText)
  @Matches(PHONE_REGEX, { message: PHONE_MESSAGE })
  phone?: string;

  @IsOptional()
  @Transform(trimText)
  @IsString()
  @MaxLength(200)
  address?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  timezone?: string;

  @IsOptional()
  @Matches(CURRENCY_REGEX, { message: CURRENCY_MESSAGE })
  currency?: string;

  @IsOptional()
  @IsInt()
  @IsIn([15, 30, 60], { message: 'El intervalo debe ser 15, 30 o 60 minutos' })
  slotIntervalMinutes?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10080)
  minNoticeMinutes?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(365)
  maxAdvanceDays?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10080)
  cancellationWindowMinutes?: number;
}

export class CreateServiceDto {
  @Transform(trimText)
  @IsString()
  @MinLength(2, { message: 'El nombre es demasiado corto' })
  @MaxLength(80, { message: 'El nombre es demasiado largo' })
  name!: string;

  @IsOptional()
  @Transform(trimText)
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsInt()
  @Min(5, { message: 'La duración mínima es 5 minutos' })
  @Max(480, { message: 'La duración máxima es 480 minutos' })
  durationMinutes!: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(9999999999)
  price?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1000)
  sortOrder?: number;
}

export class UpdateServiceDto {
  @IsOptional()
  @Transform(trimText)
  @IsString()
  @MinLength(2, { message: 'El nombre es demasiado corto' })
  @MaxLength(80, { message: 'El nombre es demasiado largo' })
  name?: string;

  @IsOptional()
  @Transform(trimText)
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsOptional()
  @IsInt()
  @Min(5, { message: 'La duración mínima es 5 minutos' })
  @Max(480, { message: 'La duración máxima es 480 minutos' })
  durationMinutes?: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(9999999999)
  price?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1000)
  sortOrder?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
