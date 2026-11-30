import {
  IsString,
  IsNumber,
  IsEnum,
  IsOptional,
  IsBoolean,
  IsIn,
  IsObject,
  Max,
  Min,
} from 'class-validator';
import { RISK_RESPONSES, RiskResponse } from '../schemas/risk.schema';

export class CreateRiskDto {
  @IsString()
  description!: string;

  @IsNumber()
  probability!: number; // 0-100 (%)

  @IsNumber()
  impact!: number; // 1-5

  @IsEnum(['baixa', 'média', 'alta'])
  @IsOptional()
  severity?: 'baixa' | 'média' | 'alta';

  @IsString()
  @IsOptional()
  mitigationPlan?: string;

  @IsString()
  @IsOptional()
  trigger?: string;

  @IsEnum(['identificado', 'mitigando', 'resolvido', 'aceito'])
  @IsOptional()
  status?: 'identificado' | 'mitigando' | 'resolvido' | 'aceito';

  @IsString()
  @IsOptional()
  owner?: string;

  @IsString()
  @IsOptional()
  targetResolutionDate?: string;
}

export class UpdateRiskDto {
  @IsString()
  @IsOptional()
  description?: string;

  @IsNumber()
  @IsOptional()
  probability?: number;

  @IsNumber()
  @IsOptional()
  impact?: number;

  @IsEnum(['baixa', 'média', 'alta'])
  @IsOptional()
  severity?: 'baixa' | 'média' | 'alta';

  @IsString()
  @IsOptional()
  mitigationPlan?: string;

  @IsString()
  @IsOptional()
  trigger?: string;

  @IsEnum(['identificado', 'mitigando', 'resolvido', 'aceito'])
  @IsOptional()
  status?: 'identificado' | 'mitigando' | 'resolvido' | 'aceito';

  @IsString()
  @IsOptional()
  owner?: string;

  @IsString()
  @IsOptional()
  targetResolutionDate?: string;
}

export class AssessRisksDto {
  /** Observação extra do usuário; o contexto do projeto é montado no backend */
  @IsString()
  @IsOptional()
  projectDescription?: string;
}

/** Resposta escolhida para um risco */
export class RespondRiskDto {
  @IsIn([...RISK_RESPONSES])
  response!: RiskResponse;

  /** Sinal a acompanhar (watch/habit/plan/once) */
  @IsObject()
  @IsOptional()
  signal?: { metric?: string; threshold?: number; weeks?: number };

  /** accept: em quantas semanas olhar de novo */
  @IsNumber()
  @Min(1)
  @Max(104)
  @IsOptional()
  reviewWeeks?: number;

  /** habit: frequência da tarefa recorrente */
  @IsIn(['daily', 'weekly'])
  @IsOptional()
  frequency?: 'daily' | 'weekly';
}

/** Resposta à pergunta "isso aconteceu?" ou "já tratei" */
export class CheckRiskSignalDto {
  @IsBoolean()
  happened!: boolean;
}

/** "Rever horas por semana": sem `apply`, só mostra o efeito no prazo */
export class WeeklyHoursDto {
  @IsNumber()
  @Min(0.5)
  @Max(80)
  weeklyHours!: number;

  @IsBoolean()
  @IsOptional()
  updateDeadline?: boolean;

  @IsBoolean()
  @IsOptional()
  apply?: boolean;
}
