import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsMongoId,
  IsOptional,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { DAY_KEY } from '../routine/routine.util';

const DAY_MESSAGE = 'O dia precisa ser AAAA-MM-DD';
const MAX_TASKS = 500;

/** Todo pedido diz o fuso: "hoje" é o dia de quem usa, não o do servidor. */
export class LocalDayDto {
  /** `Date#getTimezoneOffset()` do cliente. */
  @IsInt()
  @Min(-840)
  @Max(840)
  tzOffsetMinutes!: number;
}

export class MarkAbsenceDto extends LocalDayDto {
  @Matches(DAY_KEY, { message: DAY_MESSAGE })
  from!: string;

  @Matches(DAY_KEY, { message: DAY_MESSAGE })
  to!: string;
}

export class MoveTaskDto {
  @IsMongoId()
  taskId!: string;

  /** O novo prazo, ou `null` para tirar a data. */
  @IsOptional()
  @Matches(DAY_KEY, { message: DAY_MESSAGE })
  to!: string | null;
}

export class ComebackDto extends LocalDayDto {
  /** Contar os dias parados como ausência: a sequência volta e o que venceu neles passa para hoje. */
  @IsBoolean()
  wasAway!: boolean;

  @IsArray()
  @ArrayMaxSize(3, { message: 'Escolha no máximo 3 focos.' })
  @IsMongoId({ each: true })
  focusTaskIds!: string[];

  @IsArray()
  @ArrayMaxSize(MAX_TASKS)
  @ValidateNested({ each: true })
  @Type(() => MoveTaskDto)
  moves!: MoveTaskDto[];

  @IsArray()
  @ArrayMaxSize(MAX_TASKS)
  @IsMongoId({ each: true })
  archiveTaskIds!: string[];
}
