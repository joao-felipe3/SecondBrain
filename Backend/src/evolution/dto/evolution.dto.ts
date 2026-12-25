import { Type } from 'class-transformer';
import { IsIn, IsOptional, Matches } from 'class-validator';
import { EVOLUTION_PERIODS, type EvolutionPeriod } from '../rules/evolution.util';
import { MONTH_KEY } from '../rules/month.util';

export class EvolutionPeriodDto {
  /** Quantas semanas inteiras olhar. */
  @IsOptional()
  @Type(() => Number)
  @IsIn(EVOLUTION_PERIODS)
  weeks: EvolutionPeriod = 12;
}

export class EvolutionMonthDto {
  /** AAAA-MM. Sem ele, o mês em andamento, ou o anterior na primeira semana do mês. */
  @IsOptional()
  @Matches(MONTH_KEY, { message: 'O mês precisa ser AAAA-MM' })
  month?: string;
}
