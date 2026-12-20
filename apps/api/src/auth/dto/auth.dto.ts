import { Transform } from 'class-transformer';
import {
  Equals, IsBoolean, IsDateString, IsEmail, IsIn, IsInt, IsOptional, IsString, Length, Matches, MaxLength,
} from 'class-validator';
import { Sex } from '../../generated/prisma/enums';

export const PASSWORD_RULE = /^(?=.*\p{L})(?=.*\d).{8,72}$/u;
const PASSWORD_MESSAGE = 'Password must be 8 to 72 characters with at least one letter and one number';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const emptyToUndefined = ({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() === '' ? undefined : typeof value === 'string' ? value.trim() : value;

export class RegisterDto {
  @Transform(trim) @IsString() @Length(2, 120) fullName!: string;
  @Transform(trim) @IsString() @MaxLength(25) phone!: string;
  @Transform(emptyToUndefined) @IsOptional() @IsEmail() @MaxLength(160) email?: string;
  @IsString() @Matches(PASSWORD_RULE, { message: PASSWORD_MESSAGE }) password!: string;
  @IsIn(Object.values(Sex)) sex!: Sex;
  /** YYYY-MM-DD */
  @IsDateString({ strict: true }) dateOfBirth!: string;
  @IsInt() divisionId!: number;
  @IsInt() districtId!: number;
  @IsOptional() @IsInt() upazilaId?: number;
  @Transform(emptyToUndefined) @IsOptional() @IsString() @MaxLength(200) institution?: string;
  @Transform(emptyToUndefined) @IsOptional() @IsString() @MaxLength(25) guardianPhone?: string;
  @IsOptional() @IsIn(['bn', 'en']) language?: 'bn' | 'en';
  @Equals(true, { message: 'You must accept the terms to register' }) @IsBoolean() acceptTerms!: boolean;
}

export class VerifyPhoneDto {
  @Transform(trim) @IsString() @MaxLength(25) phone!: string;
  @Transform(trim) @Matches(/^\d{6}$/, { message: 'The code has 6 digits' }) code!: string;
}

export class ResendOtpDto {
  @Transform(trim) @IsString() @MaxLength(25) phone!: string;
}

export class LoginDto {
  /** Phone number or email. */
  @Transform(trim) @IsString() @MaxLength(160) identifier!: string;
  @IsString() @MaxLength(100) password!: string;
}

export class ForgotPasswordDto {
  @Transform(trim) @IsString() @MaxLength(160) identifier!: string;
}

export class ResetPasswordDto {
  @Transform(trim) @IsString() @MaxLength(160) identifier!: string;
  @Transform(trim) @Matches(/^\d{6}$/, { message: 'The code has 6 digits' }) code!: string;
  @IsString() @Matches(PASSWORD_RULE, { message: PASSWORD_MESSAGE }) newPassword!: string;
}

export class ChangePasswordDto {
  @IsString() @MaxLength(100) currentPassword!: string;
  @IsString() @Matches(PASSWORD_RULE, { message: PASSWORD_MESSAGE }) newPassword!: string;
}

export class UpdateProfileDto {
  @Transform(trim) @IsOptional() @IsString() @Length(2, 120) fullName?: string;
  @Transform(emptyToUndefined) @IsOptional() @IsEmail() @MaxLength(160) email?: string;
  @IsOptional() @IsIn(Object.values(Sex)) sex?: Sex;
  @IsOptional() @IsDateString({ strict: true }) dateOfBirth?: string;
  @IsOptional() @IsInt() divisionId?: number;
  @IsOptional() @IsInt() districtId?: number;
  @IsOptional() @IsInt() upazilaId?: number;
  @Transform(emptyToUndefined) @IsOptional() @IsString() @MaxLength(200) institution?: string;
  @Transform(emptyToUndefined) @IsOptional() @IsString() @MaxLength(25) guardianPhone?: string;
  @IsOptional() @IsIn(['bn', 'en']) language?: 'bn' | 'en';
}
