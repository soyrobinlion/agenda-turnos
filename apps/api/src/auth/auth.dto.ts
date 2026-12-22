import { Transform } from 'class-transformer';
import {
  Equals,
  IsBoolean,
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

type TransformInput = { value: unknown };

const normalizeEmail = ({ value }: TransformInput): unknown =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

const trimText = ({ value }: TransformInput): unknown =>
  typeof value === 'string' ? value.trim() : value;

const PASSWORD_LETTER_AND_NUMBER = /^(?=.*[A-Za-z])(?=.*\d).+$/;
const PASSWORD_LENGTH_MESSAGE =
  'La contraseña debe tener entre 8 y 128 caracteres';
const PASSWORD_CONTENT_MESSAGE =
  'La contraseña debe tener al menos una letra y un número';
const EMAIL_MESSAGE = 'Correo electrónico inválido';
const TERMS_MESSAGE = 'Debes aceptar los términos y la política de privacidad';

export class RegisterDto {
  @Transform(normalizeEmail)
  @IsEmail({}, { message: EMAIL_MESSAGE })
  @MaxLength(254)
  email!: string;

  @IsString()
  @MinLength(8, { message: PASSWORD_LENGTH_MESSAGE })
  @MaxLength(128, { message: PASSWORD_LENGTH_MESSAGE })
  @Matches(PASSWORD_LETTER_AND_NUMBER, { message: PASSWORD_CONTENT_MESSAGE })
  password!: string;

  @Transform(trimText)
  @IsString()
  @MinLength(2, { message: 'El nombre es demasiado corto' })
  @MaxLength(100, { message: 'El nombre es demasiado largo' })
  fullName!: string;

  @IsOptional()
  @Transform(trimText)
  @Matches(/^[0-9+()\-\s]{7,20}$/, { message: 'Teléfono inválido' })
  phone?: string;

  @IsBoolean({ message: TERMS_MESSAGE })
  @Equals(true, { message: TERMS_MESSAGE })
  acceptTerms!: boolean;
}

export class LoginDto {
  @Transform(normalizeEmail)
  @IsEmail({}, { message: EMAIL_MESSAGE })
  email!: string;

  @IsString()
  @IsNotEmpty({ message: 'La contraseña es obligatoria' })
  @MaxLength(128)
  password!: string;
}

export class EmailDto {
  @Transform(normalizeEmail)
  @IsEmail({}, { message: EMAIL_MESSAGE })
  email!: string;
}

export class TokenDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(256)
  token!: string;
}

export class RefreshDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(256)
  refreshToken!: string;
}

export class ResetPasswordDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(256)
  token!: string;

  @IsString()
  @MinLength(8, { message: PASSWORD_LENGTH_MESSAGE })
  @MaxLength(128, { message: PASSWORD_LENGTH_MESSAGE })
  @Matches(PASSWORD_LETTER_AND_NUMBER, { message: PASSWORD_CONTENT_MESSAGE })
  newPassword!: string;
}

export class ChangePasswordDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  currentPassword!: string;

  @IsString()
  @MinLength(8, { message: PASSWORD_LENGTH_MESSAGE })
  @MaxLength(128, { message: PASSWORD_LENGTH_MESSAGE })
  @Matches(PASSWORD_LETTER_AND_NUMBER, { message: PASSWORD_CONTENT_MESSAGE })
  newPassword!: string;
}
