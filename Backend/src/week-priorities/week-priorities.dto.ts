import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsMongoId,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { DAY_KEY } from '../routine/routine.util';

export const MAX_WEEK_PRIORITIES = 3;

export class WeekPriorityDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(140)
  name!: string;

  @IsOptional()
  @IsMongoId()
  taskId?: string | null;
}

export class ChooseWeekPrioritiesDto {
  /** O dia local de quem escolhe. */
  @Matches(DAY_KEY, { message: 'O dia precisa ser AAAA-MM-DD' })
  today!: string;

  @IsArray()
  @ArrayMaxSize(MAX_WEEK_PRIORITIES, { message: 'Escolha no máximo 3 prioridades.' })
  @ValidateNested({ each: true })
  @Type(() => WeekPriorityDto)
  items!: WeekPriorityDto[];
}

export class WeekPriorityDoneDto {
  @IsBoolean()
  done!: boolean;
}
