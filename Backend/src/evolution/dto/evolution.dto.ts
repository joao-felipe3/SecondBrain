import { Type } from 'class-transformer';
import { IsIn, IsOptional } from 'class-validator';
import { EVOLUTION_PERIODS, type EvolutionPeriod } from '../rules/evolution.util';

export class EvolutionPeriodDto {
  /** Quantas semanas inteiras olhar. */
  @IsOptional()
  @Type(() => Number)
  @IsIn(EVOLUTION_PERIODS)
  weeks: EvolutionPeriod = 12;
}
