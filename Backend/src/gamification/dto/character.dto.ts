import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';
import { MOODS, type Mood } from '../rules/check-in.util';
import { CHARACTER_CLASS_IDS, type CharacterClassId } from '../rules/character-classes';

export class CharacterQueryDto {
  /** `Date#getTimezoneOffset()` do cliente (Brasil: 180); define o dia local das regras do jogo. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(-840)
  @Max(840)
  tzOffsetMinutes?: number;
}

export class CheckInDto {
  @IsIn([...MOODS])
  mood!: Mood;
}

export class SmallWinsDto {
  @IsIn([24, 48, 72])
  hours!: 24 | 48 | 72;
}

export class LedgerQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

export class SwitchClassDto {
  @IsIn([...CHARACTER_CLASS_IDS])
  classId!: CharacterClassId;
}

export class ManualEnergyDto {
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100)
  level!: number;
}
