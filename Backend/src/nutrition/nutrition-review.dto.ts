import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  WEEKLY_HEALTH_BLOCKERS,
  type WeeklyHealthBlocker,
} from './schemas/nutrition-weekly-review.schema';

export class UpsertWeeklyHealthReviewDto {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(6)
  @IsIn(WEEKLY_HEALTH_BLOCKERS, { each: true })
  blockers?: WeeklyHealthBlocker[];

  @IsOptional()
  @IsString()
  @MaxLength(400)
  whatWorked?: string;

  @IsString()
  @MaxLength(300)
  oneAdjustment: string;
}

export class CreateBodyMeasurementDto {
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  date?: string;

  @IsOptional()
  @IsNumber()
  @Min(20)
  @Max(350)
  weightKg?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(30)
  @Max(250)
  waistCm?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(40)
  @Max(250)
  chestCm?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(40)
  @Max(250)
  hipCm?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(15)
  @Max(100)
  armCm?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(25)
  @Max(150)
  thighCm?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  notes?: string;
}
