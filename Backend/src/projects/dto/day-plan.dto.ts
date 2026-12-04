import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Matches, Max, Min } from 'class-validator';

export class DayPlanQueryDto {
  /** Dia local do cliente (AAAA-MM-DD): o servidor nunca calcula "hoje". */
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  date!: string;

  /** Capacidade de trabalho do dia, em minutos (as configurações do usuário). */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(30)
  @Max(720)
  capacityMinutes?: number;

  /** `Date#getTimezoneOffset()` do cliente (Brasil: 180); serve para achar o dia local de cada prazo. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(-840)
  @Max(840)
  tzOffsetMinutes?: number;

  @IsOptional()
  @IsString()
  userId?: string;

  /** Pesos do plano em % (0 a 200; 100 = padrão), das configurações do usuário. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(200)
  weightDeadline?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(200)
  weightPriority?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(200)
  weightWave?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(200)
  weightDependencies?: number;

  /** Tamanho da lista "Hoje" (7 no "Hoje minimalista"; mais alto o desliga). */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  todayMax?: number;
}

export class WeeklyReviewQueryDto {
  /** Último dia da semana revisada: o dia local do cliente (AAAA-MM-DD). */
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  date!: string;

  /** `Date#getTimezoneOffset()` do cliente (Brasil: 180). */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(-840)
  @Max(840)
  tzOffsetMinutes?: number;

  @IsOptional()
  @IsString()
  userId?: string;
}
