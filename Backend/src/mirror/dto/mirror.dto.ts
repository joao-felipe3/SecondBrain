import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsMongoId,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { LEARNING_REWARD_LIMITS } from '../../settings/learning-reward';
import {
  CYCLE_TUNING,
  CYCLE_WEEKS,
  WEEK_INTENSITIES,
  type CycleWeeks,
  type WeekIntensity,
} from '../rules/cycle-plan.util';
import { FLOW_VERDICTS, type FlowVerdict } from '../rules/flow-leveling.util';
import {
  BOTTLENECKS,
  ESTIMATE_MISSES,
  WAYS,
  type Bottleneck,
  type EstimateMiss,
  type Way,
} from '../rules/debrief.util';
import { BEST_TIMES, GOAL_MAX, LIMITS, type BestTime, type Limit } from '../rules/self-profile.util';
import { START_HELP_CHOICES, type StartHelpChoice } from '../rules/start-help.util';
import { TECHNIQUE_LIMITS } from '../rules/technique.util';

const trimmed = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

export class ConversationQueryDto {
  /** O dia que está sendo encerrado (AAAA-MM-DD). Sem ele, hoje. */
  @IsOptional()
  @Matches(DAY)
  day?: string;
}

export class PatternKeyDto {
  @IsString()
  @MaxLength(200)
  key!: string;
}

export const LIGHT_WEEK_CHOICES = ['accept', 'decline', 'end'] as const;
export type LightWeekChoice = (typeof LIGHT_WEEK_CHOICES)[number];

export class LightWeekChoiceDto {
  @IsIn(LIGHT_WEEK_CHOICES)
  choice!: LightWeekChoice;
}

export class StartHelpDto {
  @IsIn(START_HELP_CHOICES)
  choice!: StartHelpChoice;
}

export class LearningRewardSignalDto {
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @IsOptional()
  @IsInt()
  @Min(LEARNING_REWARD_LIMITS.minWeight)
  @Max(LEARNING_REWARD_LIMITS.maxWeight)
  weight?: number;
}

/** Feature flags e pesos da função de recompensa do aprendizado (Fase 16, item 16, ADR-048). */
export class LearningRewardDto {
  @IsOptional()
  @ValidateNested()
  @Type(() => LearningRewardSignalDto)
  explicitFeedback?: LearningRewardSignalDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => LearningRewardSignalDto)
  completedSameDay?: LearningRewardSignalDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => LearningRewardSignalDto)
  postponedAgain?: LearningRewardSignalDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => LearningRewardSignalDto)
  ignoredSuggestion?: LearningRewardSignalDto;
}

/** O plano de algumas semanas. Metas em minutos de foco por semana. */
export class CyclePlanDto {
  @IsIn(CYCLE_WEEKS)
  weeks!: CycleWeeks;

  @IsMongoId()
  mainId!: string;

  @IsInt()
  @Min(CYCLE_TUNING.minGoal)
  @Max(CYCLE_TUNING.maxGoal)
  mainGoal!: number;

  @IsOptional()
  @IsMongoId()
  supportId?: string | null;

  @IsOptional()
  @IsInt()
  @Min(CYCLE_TUNING.minGoal)
  @Max(CYCLE_TUNING.maxGoal)
  supportGoal?: number | null;

  @IsOptional()
  @IsMongoId()
  habitId?: string | null;

  /** Intensidade de cada semana (`light`, `medium`, `heavy`); se omitido, todas médias. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(8)
  @IsIn(WEEK_INTENSITIES, { each: true })
  weekKinds?: WeekIntensity[];

  /** Dias fixos de recuperação na semana (0 = domingo … 6 = sábado, até 3). */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(CYCLE_TUNING.maxRecoveryWeekdays)
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Max(6, { each: true })
  recoveryWeekdays?: number[];
}

/** Marcar ou desmarcar um dia específico como recuperação deliberada dentro do plano. */
export class RecoveryDayDto {
  @IsBoolean()
  active!: boolean;

  /** Dia local (AAAA-MM-DD). Sem ele, vale hoje. */
  @IsOptional()
  @Matches(DAY)
  day?: string;
}

/** Correção rápida da pessoa ("foi fácil / na medida / foi difícil") para calibrar o Flow (Fase 16, itens 18 e 21). */
export class FlowFeedbackDto {
  @IsMongoId()
  taskId!: string;

  @IsIn(FLOW_VERDICTS)
  verdict!: FlowVerdict;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5)
  difficulty?: number | null;
}

/** As três perguntas, todas opcionais. O que não vier fica sem resposta. */
export class SelfProfileDto {
  @IsOptional()
  @Transform(trimmed)
  @IsString()
  @MaxLength(GOAL_MAX)
  goal?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(LIMITS.length)
  @IsIn(LIMITS, { each: true })
  limits?: Limit[] | null;

  @IsOptional()
  @IsIn(BEST_TIMES)
  bestTime?: BestTime | null;
}

/** "Quando X, eu faço Y". */
export class TechniqueDto {
  @Transform(trimmed)
  @IsString()
  @MinLength(3)
  @MaxLength(TECHNIQUE_LIMITS.when)
  when!: string;

  @Transform(trimmed)
  @IsString()
  @MinLength(3)
  @MaxLength(TECHNIQUE_LIMITS.then)
  action!: string;

  /** Só sugerir em tarefas com esta etiqueta; vazio tira a situação. */
  @IsOptional()
  @IsString()
  @MaxLength(60)
  tag?: string | null;
}

/** Só categorias. Sem nenhuma resposta, a conversa conta como pulada. */
export class DebriefAnswerDto {
  @Matches(DAY)
  day!: string;

  @IsMongoId()
  taskId!: string;

  @IsOptional()
  @IsIn(BOTTLENECKS)
  bottleneck?: Bottleneck | null;

  @IsOptional()
  @IsIn(WAYS)
  worked?: Way | null;

  @IsOptional()
  @IsIn(ESTIMATE_MISSES)
  estimate?: EstimateMiss | null;

  @IsOptional()
  @IsIn(WAYS)
  fix?: Way | null;
}
