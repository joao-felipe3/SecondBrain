import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsMongoId,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { SCHEDULE_MODES, type ScheduleMode } from '../rules/guardian-schedule.util';
import { GUARDIAN_CHOICES, type GuardianChoice } from '../rules/intervention-types';
import {
  DOPAMINE_CATEGORY_IDS,
  DOPAMINE_MATCH_TYPES,
  MAX_PATTERN_LENGTH,
  MAX_SOURCES_PER_CATEGORY,
  type DopamineCategoryId,
  type DopamineMatchType,
} from '../rules/dopamine-sources.util';
import { MAX_SIGNAL_LENGTH } from '../rules/signal-sanitizer.util';

export class DopamineSourceDto {
  @IsIn(DOPAMINE_MATCH_TYPES)
  matchType!: DopamineMatchType;

  @IsString()
  @MaxLength(MAX_PATTERN_LENGTH)
  pattern!: string;
}

export class DopamineCategoryDto {
  @IsIn(DOPAMINE_CATEGORY_IDS)
  id!: DopamineCategoryId;

  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_SOURCES_PER_CATEGORY)
  @ValidateNested({ each: true })
  @Type(() => DopamineSourceDto)
  sources?: DopamineSourceDto[];

  /** `null` tira a cota. */
  @ValidateIf((_obj, value) => value !== null && value !== undefined)
  @IsInt()
  @Min(5)
  @Max(720)
  dailyQuotaMinutes?: number | null;
}

export class GuardianScheduleDto {
  @IsIn(SCHEDULE_MODES)
  mode!: ScheduleMode;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(7)
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Max(6, { each: true })
  daysOfWeek?: number[];

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1439)
  startMinute?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1439)
  endMinute?: number;
}

export class UpdateGuardianConfigDto {
  @IsOptional()
  @ValidateNested()
  @Type(() => GuardianScheduleDto)
  schedule?: GuardianScheduleDto;

  @IsOptional()
  @IsBoolean()
  shareDetails?: boolean;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(DOPAMINE_CATEGORY_IDS.length)
  @ValidateNested({ each: true })
  @Type(() => DopamineCategoryDto)
  categories?: DopamineCategoryDto[];
}

export class DraftIfThenRuleDto {
  @IsString()
  @MinLength(5)
  @MaxLength(MAX_SIGNAL_LENGTH)
  text!: string;
}

export class GuardianChoiceDto {
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  clientEventId!: string;

  @IsMongoId()
  ruleId!: string;

  @IsIn(GUARDIAN_CHOICES)
  choice!: GuardianChoice;

  @IsISO8601()
  occurredAt!: string;
}

export class GuardianSyncQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(-840)
  @Max(840)
  tzOffsetMinutes?: number;
}
