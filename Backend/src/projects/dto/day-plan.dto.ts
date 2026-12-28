import { PickType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsMongoId,
  IsOptional,
  IsString,
  Matches,
  Max,
  Min,
} from 'class-validator';

export class DayPlanQueryDto {
  /** Dia local do cliente (AAAA-MM-DD): o servidor nunca calcula "hoje". */
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  date!: string;

  /** Capacidade de trabalho do dia, em minutos (as configurações do usuário). */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(30)
  /** O dia inteiro: com rotina, o tempo livre que o próprio plano devolve pode passar de 12 h. */
  @Max(1440)
  capacityMinutes?: number;

  /** `Date#getTimezoneOffset()` do cliente (Brasil: 180); serve para achar o dia local de cada prazo. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(-840)
  @Max(840)
  tzOffsetMinutes?: number;

  @IsOptional()
  @IsString()
  userId?: string;

  /** Pesos do plano em % (0 a 200; 100 = padrão), das configurações do usuário. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(200)
  weightDeadline?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(200)
  weightPriority?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(200)
  weightWave?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(200)
  weightDependencies?: number;

  /** Tamanho da lista "Hoje" (7 no "Hoje minimalista"; mais alto o desliga). */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  todayMax?: number;
}

export class WeekFitQueryDto extends PickType(DayPlanQueryDto, [
  'date',
  'capacityMinutes',
  'tzOffsetMinutes',
] as const) {
  /** Minutos desde a meia-noite no relógio do cliente: o que já passou de hoje não é tempo livre. */
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1439)
  nowMinute!: number;
}

export const WEEK_CHOICES = ['accept', 'ignore', 'undo'] as const;

/** A resposta a uma proposta, com o mesmo pedido que a mostrou. */
export class WeekAdjustmentDto extends WeekFitQueryDto {
  @IsIn(WEEK_CHOICES)
  choice!: (typeof WEEK_CHOICES)[number];

  @IsString()
  @Matches(/^(move|goal):[a-f\d]{24}$/)
  key!: string;

  /** O dia ou a meta que a pessoa leu na proposta. */
  @IsString()
  @Matches(/^(\d{4}-\d{2}-\d{2}|\d{1,4})$/)
  to!: string;
}

export class NightPlanQueryDto extends PickType(WeekFitQueryDto, ['date', 'nowMinute'] as const) {}

export const NIGHT_PLAN_CHOICES = ['accept', 'swap', 'ignore', 'undo'] as const;

/** A resposta à sugestão do dia, com os focos que a pessoa leu. */
export class NightPlanAnswerDto extends NightPlanQueryDto {
  @IsIn(NIGHT_PLAN_CHOICES)
  choice!: (typeof NIGHT_PLAN_CHOICES)[number];

  @IsArray()
  @ArrayMaxSize(3)
  @IsMongoId({ each: true })
  focusIds!: string[];

  /** Só na troca: o foco que sai. */
  @IsOptional()
  @IsMongoId()
  taskId?: string;
}

export class WeeklyReviewQueryDto {
  /** Último dia da semana revisada: o dia local do cliente (AAAA-MM-DD). */
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  date!: string;

  /** `Date#getTimezoneOffset()` do cliente (Brasil: 180). */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(-840)
  @Max(840)
  tzOffsetMinutes?: number;

  @IsOptional()
  @IsString()
  userId?: string;
}
