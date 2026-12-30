import { PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsObject, IsOptional, IsString, Matches, MaxLength, Max, Min, ValidateIf } from 'class-validator';

const STATUSES = ['DRAFT', 'PUBLISHED', 'ARCHIVED'];
const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const MEDIA_URL = /^(\/(?!\/)[^\s"'()<>\\]+|https:\/\/[^\s"'()<>\\]+)$/;
const HEX_COLOUR = /^#[0-9a-fA-F]{6}$/;

export class CreateCourseDto {
  @Matches(/^[a-z0-9][a-z0-9-]{2,59}$/, { message: 'Use 3-60 lowercase letters, numbers or hyphens' }) slug!: string;
  @Transform(trim) @IsString() @MaxLength(200) titleBn!: string;
  @Transform(trim) @IsString() @MaxLength(200) titleEn!: string;
  @IsOptional() @IsString() @MaxLength(2000) descriptionBn?: string;
  @IsOptional() @IsString() @MaxLength(2000) descriptionEn?: string;
  @IsOptional() @IsInt() @Min(1) @Max(100) passMarkPercent?: number;
  @IsOptional() @IsInt() @Min(1) @Max(120) validityMonths?: number;
}
export class UpdateCourseDto extends PartialType(CreateCourseDto) {
  @IsOptional() @IsIn(STATUSES) status?: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
}

export class CreateModuleDto {
  @IsInt() courseId!: number;
  @Transform(trim) @IsString() @MaxLength(250) titleBn!: string;
  @Transform(trim) @IsString() @MaxLength(250) titleEn!: string;
  @IsOptional() @IsString() @MaxLength(2000) descriptionBn?: string;
  @IsOptional() @IsString() @MaxLength(2000) descriptionEn?: string;
  @IsOptional() @IsString() @MaxLength(20) icon?: string;
  @IsOptional() @ValidateIf((o) => o.heroImageUrl !== '') @IsString() @MaxLength(500)
  @Matches(MEDIA_URL, { message: 'Use an image address that starts with / or https://' }) heroImageUrl?: string;
  @IsOptional() @ValidateIf((o) => o.heroImageUrlEn !== '') @IsString() @MaxLength(500)
  @Matches(MEDIA_URL, { message: 'Use an image address that starts with / or https://' }) heroImageUrlEn?: string;
  @IsOptional() @IsIn(['BACKGROUND', 'BANNER']) heroMode?: 'BACKGROUND' | 'BANNER';
  @IsOptional() @IsInt() @Min(0) @Max(90) heroOverlay?: number;
  @IsOptional() @IsBoolean() heroStatShow?: boolean;
  @IsOptional() @Matches(HEX_COLOUR, { message: 'Use a colour like #8FCBFF' }) heroStatBg?: string;
  @IsOptional() @Matches(HEX_COLOUR, { message: 'Use a colour like #0B1B2B' }) heroStatColor?: string;
  @IsOptional() @IsInt() @Min(0) @Max(95) heroStatX?: number;
  @IsOptional() @IsInt() @Min(0) @Max(95) heroStatY?: number;
  @IsOptional() @IsObject() heroLayout?: Record<string, unknown>;
}
export class UpdateModuleDto {
  @Transform(trim) @IsOptional() @IsString() @MaxLength(250) titleBn?: string;
  @Transform(trim) @IsOptional() @IsString() @MaxLength(250) titleEn?: string;
  @IsOptional() @IsString() @MaxLength(2000) descriptionBn?: string;
  @IsOptional() @IsString() @MaxLength(2000) descriptionEn?: string;
  @IsOptional() @IsString() @MaxLength(20) icon?: string;
  @IsOptional() @ValidateIf((o) => o.heroImageUrl !== '') @IsString() @MaxLength(500)
  @Matches(MEDIA_URL, { message: 'Use an image address that starts with / or https://' }) heroImageUrl?: string;
  @IsOptional() @ValidateIf((o) => o.heroImageUrlEn !== '') @IsString() @MaxLength(500)
  @Matches(MEDIA_URL, { message: 'Use an image address that starts with / or https://' }) heroImageUrlEn?: string;
  @IsOptional() @IsIn(['BACKGROUND', 'BANNER']) heroMode?: 'BACKGROUND' | 'BANNER';
  @IsOptional() @IsInt() @Min(0) @Max(90) heroOverlay?: number;
  @IsOptional() @IsBoolean() heroStatShow?: boolean;
  @IsOptional() @Matches(HEX_COLOUR, { message: 'Use a colour like #8FCBFF' }) heroStatBg?: string;
  @IsOptional() @Matches(HEX_COLOUR, { message: 'Use a colour like #0B1B2B' }) heroStatColor?: string;
  @IsOptional() @IsInt() @Min(0) @Max(95) heroStatX?: number;
  @IsOptional() @IsInt() @Min(0) @Max(95) heroStatY?: number;
  @IsOptional() @IsObject() heroLayout?: Record<string, unknown>;
  @IsOptional() @IsIn(STATUSES) status?: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
}

export class CreateLessonDto {
  @IsInt() moduleId!: number;
  @Transform(trim) @IsString() @MaxLength(250) titleBn!: string;
  @Transform(trim) @IsString() @MaxLength(250) titleEn!: string;
  @IsOptional() @IsString() @MaxLength(1000) summaryBn?: string;
  @IsOptional() @IsString() @MaxLength(1000) summaryEn?: string;
  @IsOptional() @IsString() @MaxLength(1_500_000) bodyBn?: string;
  @IsOptional() @IsString() @MaxLength(1_500_000) bodyEn?: string;
  @IsOptional() @IsInt() @Min(1) @Max(600) estimatedMinutes?: number;
  @IsOptional() @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) @MaxLength(60, { each: true }) widgets?: string[];
}
export class UpdateLessonDto {
  @Transform(trim) @IsOptional() @IsString() @MaxLength(250) titleBn?: string;
  @Transform(trim) @IsOptional() @IsString() @MaxLength(250) titleEn?: string;
  @IsOptional() @IsString() @MaxLength(1000) summaryBn?: string;
  @IsOptional() @IsString() @MaxLength(1000) summaryEn?: string;
  @IsOptional() @IsString() @MaxLength(1_500_000) bodyBn?: string;
  @IsOptional() @IsString() @MaxLength(1_500_000) bodyEn?: string;
  @IsOptional() @IsInt() @Min(1) @Max(600) estimatedMinutes?: number;
  @IsOptional() @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) @MaxLength(60, { each: true }) widgets?: string[];
  @IsOptional() @IsString() @MaxLength(300) note?: string;
}
export class ReorderDto {
  @IsArray() @ArrayMaxSize(500) @IsInt({ each: true }) ids!: number[];
}
export class RejectDto {
  @IsOptional() @IsString() @MaxLength(500) note?: string;
}
