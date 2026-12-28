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
import { FOCUS_PHASES, type FocusPhase } from '../schemas/guardian-focus.schema';
import { CONTRACT_APP_ACTIONS, type ContractAppAction } from '../rules/focus-contract.util';
import { SCHEDULE_MODES, type ScheduleMode } from '../rules/guardian-schedule.util';
import {
  COVER_PHASES,
  GUARDIAN_CHOICES,
  type CoverPhase,
  type GuardianChoice,
} from '../rules/intervention-types';
import {
  DOPAMINE_CATEGORY_IDS,
  DOPAMINE_MATCH_TYPES,
  MAX_YOUTUBE_STUDY_CHANNELS,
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

export class GuardianSoftBlockDto {
  @IsOptional()
  @IsBoolean()
  focus?: boolean;

  @IsOptional()
  @IsBoolean()
  breaks?: boolean;
}

export class GuardianEscalationDto {
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @IsOptional()
  @IsIn(CONTRACT_APP_ACTIONS)
  appAction?: ContractAppAction;
}

export class ReleaseEscalationDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  clientEventId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  reason?: string;

  @IsOptional()
  @IsISO8601()
  occurredAt?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(-840)
  @Max(840)
  tzOffsetMinutes?: number;
}

/** Sem `phase`, a sessão acabou ou foi pausada. */
export class GuardianFocusDto {
  @IsOptional()
  @IsIn(FOCUS_PHASES)
  phase?: FocusPhase;

  @ValidateIf((dto: GuardianFocusDto) => dto.phase !== undefined)
  @IsISO8601()
  endsAt?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  taskName?: string;
}

export class UpdateGuardianConfigDto {
  @IsOptional()
  @ValidateNested()
  @Type(() => GuardianSoftBlockDto)
  softBlock?: GuardianSoftBlockDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => GuardianEscalationDto)
  escalation?: GuardianEscalationDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => GuardianScheduleDto)
  schedule?: GuardianScheduleDto;

  @IsOptional()
  @IsBoolean()
  shareDetails?: boolean;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_YOUTUBE_STUDY_CHANNELS)
  @ArrayUnique()
  @IsString({ each: true })
  @MaxLength(200, { each: true })
  studyChannels?: string[];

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

  /** Sem regra: foi o bloqueio suave de uma sessão do cronômetro ou de um contrato, e `phase` diz qual. */
  @ValidateIf((dto: GuardianChoiceDto) => dto.ruleId !== undefined || dto.phase === undefined)
  @IsMongoId()
  ruleId?: string;

  @IsOptional()
  @IsIn(COVER_PHASES)
  phase?: CoverPhase;

  /** Ausente quando o site só está na lista da Pausa Limpa. */
  @IsOptional()
  @IsIn(DOPAMINE_CATEGORY_IDS)
  category?: DopamineCategoryId;

  @IsIn(GUARDIAN_CHOICES)
  choice!: GuardianChoice;

  @IsISO8601()
  occurredAt!: string;
}

export class GuardianHistoryQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

export class GuardianSyncQueryDto {
  /** O app do celular: não conta como o computador na trava das fontes. */
  @IsOptional()
  @IsIn(['phone'])
  client?: 'phone';

  /** A extensão do navegador está respondendo ao Guardião? Ausente nas versões antigas dele. */
  @IsOptional()
  @IsIn(['on', 'off'])
  extension?: 'on' | 'off';

  /** O Guardião está pausado no computador: continua sincronizando, mas não tranca nada. */
  @IsOptional()
  @IsIn(['on'])
  paused?: 'on';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(-840)
  @Max(840)
  tzOffsetMinutes?: number;
}
