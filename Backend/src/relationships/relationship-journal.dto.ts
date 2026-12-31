import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsArray, IsBoolean, IsIn, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import type { AgreementReviewOutcome } from './schemas/relationship-agreement.schema';
import type { ReflectionKind } from './schemas/relationship-reflection.schema';

const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export class CreateMomentDto {
  @ApiProperty()
  @IsString()
  personId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(DAY_PATTERN)
  date?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(160)
  title?: string;

  @ApiProperty()
  @IsString()
  @MaxLength(3000)
  text!: string;

  @ApiPropertyOptional({ description: 'Data URL base64 de imagem (PNG/JPEG/WebP), cifrada no banco' })
  @IsOptional()
  @IsString()
  @MaxLength(950_000)
  photoDataUrl?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  photoCaption?: string;
}

export class CreateReflectionDto {
  @ApiProperty()
  @IsString()
  personId!: string;

  @ApiProperty({ enum: ['weekly', 'my_side', 'after_fight'] })
  @IsIn(['weekly', 'my_side', 'after_fight'])
  kind!: ReflectionKind;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(DAY_PATTERN)
  date?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  whatWasGood?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  whatSheMentioned?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  whatToSayToHer?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  reviewedGratitudeIds?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  whatIFeel?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  whatINeed?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  whatIWantToTalk?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  cooledDown?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2500)
  facts?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2500)
  neutralObserverView?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2500)
  obstaclesNextTime?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2500)
  whatToAskHer?: string;
}

export class CreateAgreementDto {
  @ApiProperty()
  @IsString()
  personId!: string;

  @ApiProperty()
  @IsString()
  @MaxLength(200)
  title!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  details?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(DAY_PATTERN)
  agreedDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(DAY_PATTERN)
  reviewDate?: string | null;
}

export class ReviewAgreementDto {
  @ApiProperty({ enum: ['works', 'needs_change', 'retired'] })
  @IsIn(['works', 'needs_change', 'retired'])
  outcome!: AgreementReviewOutcome;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1200)
  reviewNote?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(DAY_PATTERN)
  nextReviewDate?: string | null;
}
