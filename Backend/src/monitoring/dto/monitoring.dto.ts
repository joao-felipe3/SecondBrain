import { Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsOptional, IsString, MaxLength, ValidateIf } from 'class-validator';
import type {
  PrivacyMatchType,
  SignalClassification,
  SignalSource,
} from '../rules/signal-sanitizer.util';

export class UpsertPrivacyRuleDto {
  @IsString()
  @MaxLength(120)
  pattern!: string;

  @IsOptional()
  @IsIn(['domain', 'app', 'keyword'])
  matchType?: PrivacyMatchType;

  @IsOptional()
  @IsBoolean()
  recordSignal?: boolean;

  @IsOptional()
  @IsBoolean()
  allowAi?: boolean;

  @IsOptional()
  @ValidateIf((_obj, value) => value !== null && value !== undefined)
  @IsIn(['productive', 'neutral', 'distracted'])
  forcedLabel?: SignalClassification | null;
}

export class RecordSignalDto {
  @IsString()
  @MaxLength(2000)
  text!: string;

  @IsOptional()
  @IsIn(['manual', 'app', 'os-guardian'])
  source?: SignalSource;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  appOrSite?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  categoryHint?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  activeTaskId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  tzOffsetMinutes?: number;
}

export class TogglePauseDto {
  @IsOptional()
  @IsBoolean()
  paused?: boolean;
}

export class SignalsQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  limit?: number;
}

export class SignalFeedbackDto {
  @IsIn(['productive', 'neutral', 'distracted'])
  classification!: SignalClassification;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  note?: string;

  @IsOptional()
  @IsBoolean()
  createRule?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  rulePattern?: string;

  @IsOptional()
  @IsIn(['domain', 'app', 'keyword'])
  matchType?: PrivacyMatchType;

  @IsOptional()
  @IsBoolean()
  allowAi?: boolean;
}
