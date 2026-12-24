import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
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

const DAY_MESSAGE = 'O dia precisa ser AAAA-MM-DD';

export class DayLayoutQueryDto {
  @Matches(DAY_KEY, { message: DAY_MESSAGE })
  date!: string;
}

export class DayPlacementDto {
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  taskId!: string;

  @IsInt()
  @Min(0)
  @Max(100)
  window!: number;
}

export class SaveDayLayoutDto {
  @Matches(DAY_KEY, { message: DAY_MESSAGE })
  day!: string;

  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => DayPlacementDto)
  placements!: DayPlacementDto[];

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(2880)
  resumeAt?: number | null;
}
