import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { DOPAMINE_CATEGORY_IDS, type DopamineCategoryId } from '../rules/dopamine-sources.util';
import {
  RULE_ACTION_TYPES,
  RULE_TRIGGER_TYPES,
  type IfThenActionType,
  type IfThenTriggerType,
} from '../rules/intervention-types';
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
  /** O Guardião não manda texto: só categoria, duração e horário (Fase 13, item 6). */
  @ValidateIf((dto: RecordSignalDto) => dto.source !== 'os-guardian')
  @IsString()
  @MaxLength(2000)
  text?: string;

  @IsOptional()
  @IsIn(DOPAMINE_CATEGORY_IDS)
  dopamineCategory?: DopamineCategoryId;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(86_400)
  durationSeconds?: number;

  /** Início da visita; sem ele, conta para trás a partir de agora. */
  @IsOptional()
  @IsISO8601()
  occurredAt?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  clientEventId?: string;

  /** Outra parte de uma visita longa: soma na cota, mas não é uma distração nova. */
  @IsOptional()
  @IsBoolean()
  continuation?: boolean;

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

export class IfThenTriggerDto {
  @IsIn(RULE_TRIGGER_TYPES)
  type!: IfThenTriggerType;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(20)
  minPostpones?: number;

  @IsOptional()
  @IsString()
  @MaxLength(5)
  hhmm?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10)
  minStreak?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5)
  maxRating?: number;

  @IsOptional()
  @IsIn(DOPAMINE_CATEGORY_IDS)
  category?: DopamineCategoryId;

  @IsOptional()
  @IsInt()
  @Min(10)
  @Max(100)
  quotaPercent?: number;
}

export class IfThenActionDto {
  @IsIn(RULE_ACTION_TYPES)
  type!: IfThenActionType;

  @IsString()
  @MaxLength(220)
  message!: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(30)
  sprintMinutes?: number;
}

export class CreateIfThenRuleDto {
  @IsString()
  @MaxLength(100)
  name!: string;

  @IsObject()
  @ValidateNested()
  @Type(() => IfThenTriggerDto)
  trigger!: IfThenTriggerDto;

  @IsObject()
  @ValidateNested()
  @Type(() => IfThenActionDto)
  action!: IfThenActionDto;

  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(1440)
  cooldownMinutes?: number;

  @IsOptional()
  @IsBoolean()
  enabled?: boolean;
}

export class UpdateIfThenRuleDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  name?: string;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => IfThenTriggerDto)
  trigger?: IfThenTriggerDto;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => IfThenActionDto)
  action?: IfThenActionDto;

  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(1440)
  cooldownMinutes?: number;

  @IsOptional()
  @IsBoolean()
  enabled?: boolean;
}

export class SnoozeInterventionDto {
  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(240)
  minutes?: number;
}

export class RecordEmaDto {
  @IsObject()
  answers!: Record<string, number>;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(-720)
  @Max(840)
  tzOffsetMinutes?: number;
}

export class EmaSummaryQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(90)
  days?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(-720)
  @Max(840)
  tzOffsetMinutes?: number;
}
