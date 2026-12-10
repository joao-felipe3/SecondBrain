import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { DAY_KEY } from '../routine.util';
import { CLOSING_DESTINATIONS, CLOSING_TUNING } from './closing.util';

const DAY_MESSAGE = 'O dia precisa ser AAAA-MM-DD';

export class ClosingDayQueryDto {
  @Matches(DAY_KEY, { message: DAY_MESSAGE })
  date!: string;

  /** `Date#getTimezoneOffset()` do cliente. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(-840)
  @Max(840)
  tzOffsetMinutes?: number;

  /** Tarefas que o cliente alocou no dia (as fichas nas janelas), além das que o servidor já acha pendentes. */
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  taskIds?: string;
}

export class ClosingItemDto {
  @IsString()
  @MinLength(1)
  taskId!: string;

  /** Sem destino, a pendência é guardada. */
  @IsOptional()
  @IsIn([...CLOSING_DESTINATIONS])
  destination?: (typeof CLOSING_DESTINATIONS)[number];

  /** Micro-passos, quando o destino é quebrar. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(CLOSING_TUNING.stepsMax)
  @IsString({ each: true })
  steps?: string[];
}

export class PrepareItemDto {
  /** Uma tarefa que já existe... */
  @IsOptional()
  @IsString()
  taskId?: string;

  /** ...ou um item novo (material, primeira ação), que vira tarefa. */
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name?: string;
}

export class CloseDayDto {
  @Matches(DAY_KEY, { message: DAY_MESSAGE })
  day!: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(-840)
  @Max(840)
  tzOffsetMinutes?: number;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(CLOSING_TUNING.prepareMax)
  @ValidateNested({ each: true })
  @Type(() => PrepareItemDto)
  prepare?: PrepareItemDto[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(60)
  @ValidateNested({ each: true })
  @Type(() => ClosingItemDto)
  items?: ClosingItemDto[];

  /** Fechado na manhã seguinte, na versão rápida. */
  @IsOptional()
  @IsBoolean()
  late?: boolean;
}

export class SuggestStepsDto {
  @IsString()
  @MinLength(1)
  taskId!: string;

  /** Dia local do cliente (AAAA-MM-DD): conta o limite diário de pedidos à IA. */
  @Matches(DAY_KEY, { message: DAY_MESSAGE })
  day!: string;

  /** Contexto livre que a pessoa digitou ("só tenho o celular", "falta o material"). */
  @IsOptional()
  @IsString()
  @MaxLength(400)
  hint?: string;

  /** O que ela já escreveu no campo de passos: a IA continua dali. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(CLOSING_TUNING.stepsMax)
  @IsString({ each: true })
  @MaxLength(CLOSING_TUNING.stepMaxLength, { each: true })
  existingSteps?: string[];
}
