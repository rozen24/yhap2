import { Transform } from 'class-transformer';
import { IsEmail, IsIn, IsInt, IsOptional, IsString, Length, Matches, MaxLength } from 'class-validator';
import { PASSWORD_RULE } from '../../auth/dto/auth.dto';

export class UpdateStatusDto {
  @IsIn(['ACTIVE', 'SUSPENDED']) status!: 'ACTIVE' | 'SUSPENDED';
  @IsOptional() @IsString() @MaxLength(300) reason?: string;
}

export class AssignRoleDto {
  @IsString() @MaxLength(40) roleKey!: string;
  @IsOptional() @IsIn(['GLOBAL', 'DIVISION', 'DISTRICT', 'UPAZILA']) scopeType?: 'GLOBAL' | 'DIVISION' | 'DISTRICT' | 'UPAZILA';
  @IsOptional() @IsInt() scopeGeoId?: number;
}

export class CreateStaffDto extends AssignRoleDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value)) @IsString() @Length(2, 120) fullName!: string;
  @IsString() @MaxLength(25) phone!: string;
  @Transform(({ value }) => (value === '' ? undefined : value)) @IsOptional() @IsEmail() email?: string;
  @IsString() @Matches(PASSWORD_RULE, { message: 'Password must be 8 to 72 characters with at least one letter and one number' }) password!: string;
}
