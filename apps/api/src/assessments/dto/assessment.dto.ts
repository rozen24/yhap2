import { OmitType, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, ValidateNested } from 'class-validator';

export class OptionDto {
  @IsString() @MaxLength(1000) textBn!: string;
  @IsString() @MaxLength(1000) textEn!: string;
  @IsBoolean() isCorrect!: boolean;
}

export class QuestionDto {
  @IsIn(['SINGLE_CHOICE', 'MULTI_CHOICE', 'TRUE_FALSE']) type!: 'SINGLE_CHOICE' | 'MULTI_CHOICE' | 'TRUE_FALSE';
  @IsString() @MaxLength(2000) textBn!: string;
  @IsString() @MaxLength(2000) textEn!: string;
  @IsOptional() @IsString() @MaxLength(2000) explanationBn?: string;
  @IsOptional() @IsString() @MaxLength(2000) explanationEn?: string;
  @IsOptional() @IsInt() @Min(1) @Max(20) points?: number;
  @IsArray() @ArrayMinSize(2) @ArrayMaxSize(8) @ValidateNested({ each: true }) @Type(() => OptionDto) options!: OptionDto[];
}

export class CreateAssessmentDto {
  @IsInt() courseId!: number;
  @IsOptional() @IsInt() moduleId?: number;
  @IsIn(['MODULE_QUIZ', 'FINAL']) type!: 'MODULE_QUIZ' | 'FINAL';
  @IsString() @MaxLength(250) titleBn!: string;
  @IsString() @MaxLength(250) titleEn!: string;
  @IsOptional() @IsString() @MaxLength(3000) instructionsBn?: string;
  @IsOptional() @IsString() @MaxLength(3000) instructionsEn?: string;
  @IsOptional() @IsInt() @Min(1) @Max(100) passMarkPercent?: number;
  @IsOptional() @IsInt() @Min(1) @Max(300) timeLimitMinutes?: number;
  @IsOptional() @IsInt() @Min(1) @Max(20) maxAttempts?: number;
  @IsOptional() @IsInt() @Min(1) @Max(300) questionsPerAttempt?: number;
  @IsOptional() @IsBoolean() shuffleOptions?: boolean;
  @IsOptional() @IsIn(['DRAFT', 'PUBLISHED', 'ARCHIVED']) status?: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  @IsOptional() @IsArray() @ArrayMaxSize(300) @ValidateNested({ each: true }) @Type(() => QuestionDto) questions?: QuestionDto[];
}

export class UpdateAssessmentDto extends PartialType(OmitType(CreateAssessmentDto, ['courseId', 'type', 'questions'] as const)) {}

export class ReplaceQuestionsDto {
  @IsArray() @ArrayMaxSize(300) @ValidateNested({ each: true }) @Type(() => QuestionDto) questions!: QuestionDto[];
}

export class AnswerDto {
  @IsInt() questionId!: number;
  @IsArray() @ArrayMaxSize(10) @IsInt({ each: true }) optionIds!: number[];
}

export class SubmitDto {
  @IsArray() @ArrayMaxSize(300) @ValidateNested({ each: true }) @Type(() => AnswerDto) answers!: AnswerDto[];
}
