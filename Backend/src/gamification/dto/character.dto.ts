import { Type } from 'class-transformer';
import { IsIn, IsInt, IsISO8601, IsOptional, Max, Min } from 'class-validator';
import { STRESS_LEVELS, type StressLevel } from '../rules/sanity-pressure.util';
import { MOODS, type Mood } from '../rules/check-in.util';
import { DAY_CHOICES, DISPOSITIONS, type DayChoice, type Disposition } from '../rules/day-energy.util';
import { SLEEP_ANSWERS, type SleepAnswer } from '../rules/durability-rules.util';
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

  /** Quando a pessoa respondeu, se o celular estava sem internet na hora. */
  @IsOptional()
  @IsISO8601()
  at?: string;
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

export class DayCheckInDto {
  /** Opcional quando o sono de hoje já foi respondido no painel da Durabilidade. */
  @IsOptional()
  @IsIn([...SLEEP_ANSWERS])
  sleep?: SleepAnswer;

  @IsIn([...DISPOSITIONS])
  disposition!: Disposition;

  /** Quando a pessoa respondeu, se o celular estava sem internet na hora. */
  @IsOptional()
  @IsISO8601()
  at?: string;
}

export class DayModeDto {
  @IsIn([...DAY_CHOICES])
  choice!: DayChoice;
}

export class StressDto {
  @IsIn([...STRESS_LEVELS])
  level!: StressLevel;
}

export class ManualEnergyDto {
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100)
  level!: number;
}
