import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsMongoId,
  IsOptional,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export class EffortTaskDto {
  @IsMongoId()
  taskId!: string;
}

export class EffortAnswerDto extends EffortTaskDto {
  @IsInt()
  @Min(1)
  @Max(10)
  rpe!: number;
}

export class EffortNudgeDto extends EffortTaskDto {
  @IsIn(['lighter', 'heavier'])
  direction!: 'lighter' | 'heavier';

  @IsInt()
  @Min(1)
  @Max(6000)
  minutes!: number;

  /** Hora prevista, em minutos do dia; sem ela, vale agora. */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1439)
  atMinute?: number;
}

export class EffortDayItemDto {
  @IsMongoId()
  id!: string;

  @IsInt()
  @Min(1)
  @Max(6000)
  minutes!: number;
}

export class EffortDayDto {
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  date!: string;

  @IsArray()
  @ArrayMaxSize(600)
  @ValidateNested({ each: true })
  @Type(() => EffortDayItemDto)
  tasks!: EffortDayItemDto[];
}
