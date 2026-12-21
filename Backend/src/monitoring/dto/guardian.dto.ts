import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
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

export class UpdateGuardianConfigDto {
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
