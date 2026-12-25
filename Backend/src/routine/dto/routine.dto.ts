import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { DAY_KEY, ROUTINE_KINDS } from '../routine.util';

const DAY_MESSAGE = 'O dia precisa ser AAAA-MM-DD';

export class CreateRoutineBlockDto {
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  name!: string;

  @IsIn([...ROUTINE_KINDS])
  kind!: (typeof ROUTINE_KINDS)[number];

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(7)
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Max(6, { each: true })
  daysOfWeek!: number[];

  @IsInt()
  @Min(0)
  @Max(1439)
  startMinute!: number;

  @IsInt()
  @Min(5)
  @Max(1440)
  durationMinutes!: number;

  @IsOptional()
  @IsBoolean()
  isAnchor?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  energyCost?: number | null;
}

export class UpdateRoutineBlockDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  name?: string;

  @IsOptional()
  @IsIn([...ROUTINE_KINDS])
  kind?: (typeof ROUTINE_KINDS)[number];

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(7)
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
  @Min(5)
  @Max(1440)
  durationMinutes?: number;

  @IsOptional()
  @IsBoolean()
  isAnchor?: boolean;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  energyCost?: number | null;
}

export class ExceptionDto {
  @Matches(DAY_KEY, { message: DAY_MESSAGE })
  date!: string;
}

export class ApplyTemplateDto {
  @IsString()
  @MaxLength(32)
  templateId!: string;

  /** Troca a rotina que já existe pelo modelo (sem isto, com rotina já cadastrada, o pedido é recusado). */
  @IsOptional()
  @IsBoolean()
  replace?: boolean;
}

export class BudgetQueryDto {
  @Matches(DAY_KEY, { message: DAY_MESSAGE })
  date!: string;

  /** Minutos já planejados no dia; com eles a resposta traz o estado folgado, apertado ou estourou. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1440)
  plannedMinutes?: number;
}

export class WeeklyQueryDto {
  @Matches(DAY_KEY, { message: DAY_MESSAGE })
  date!: string;
}

export class AnchorDayQueryDto {
  @Matches(DAY_KEY, { message: DAY_MESSAGE })
  date!: string;

  /** `Date#getTimezoneOffset()` do cliente. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(-840)
  @Max(840)
  tzOffsetMinutes?: number;
}

export class CompleteAnchorDto {
  /** Id do bloco da rotina que é âncora, ou `manual:...` para uma âncora avulsa. */
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  blockId!: string;

  @Matches(DAY_KEY, { message: DAY_MESSAGE })
  day!: string;

  /** Nome de uma âncora avulsa. */
  @IsOptional()
  @IsString()
  @MaxLength(80)
  label?: string;

  /** `Date#getTimezoneOffset()` do cliente: diz que dia e que horas são para quem toca. */
  @IsOptional()
  @IsInt()
  @Min(-840)
  @Max(840)
  tzOffsetMinutes?: number;

  /** A refeição foi pulada (só âncoras de refeição). */
  @IsOptional()
  @IsBoolean()
  skipped?: boolean;
}

export class UndoAnchorQueryDto {
  @Matches(DAY_KEY, { message: DAY_MESSAGE })
  date!: string;
}

export class AttachTaskDto {
  @IsString()
  @MinLength(1)
  taskId!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(80)
  blockId!: string;

  @Matches(DAY_KEY, { message: DAY_MESSAGE })
  day!: string;
}

export class FirstQuestQueryDto {
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  blockId!: string;

  @Matches(DAY_KEY, { message: DAY_MESSAGE })
  date!: string;

  /** Quantas sugestões já foram trocadas ("trocar" pula para a próxima). */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(10)
  skip?: number;
}
