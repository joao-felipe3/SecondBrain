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
