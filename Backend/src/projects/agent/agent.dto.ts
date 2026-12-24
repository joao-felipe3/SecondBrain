import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { WBSNodeDto } from '../dto/wbs.dto';

export class StartAgentRunDto {
  @ApiPropertyOptional({
    description:
      'Respostas já confirmadas às perguntas do SMART. Sem elas, vale o SMART salvo no projeto (sem chamada de IA).',
    type: [String],
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(4000, { each: true })
  answers?: string[];

  @ApiPropertyOptional({
    description: 'Usar a pesquisa já guardada (método e pré-mortem) como contexto',
  })
  @IsOptional()
  @IsBoolean()
  useResearch?: boolean;

  @ApiPropertyOptional({
    description:
      'Executar até 15 buscas focadas de pilares, marcos e guias por execução e por projeto ao dia',
  })
  @IsOptional()
  @IsBoolean()
  useAutonomousResearch?: boolean;

  @ApiPropertyOptional({
    description:
      'Trocar as buscas curtas por um dossiê do modelo de deep research (GEMINI_DEEP_RESEARCH_MODEL)',
  })
  @IsOptional()
  @IsBoolean()
  useDeepResearch?: boolean;

  @ApiPropertyOptional({
    description: 'Calibrar as horas com a pesquisa de executores reais (usa o modelo forte)',
  })
  @IsOptional()
  @IsBoolean()
  calibrate?: boolean;
}

export class ResumeAgentRunDto {
  @ApiPropertyOptional({ description: 'Aceitar assim mesmo a etapa que parou por reprovação e seguir' })
  @IsOptional()
  @IsBoolean()
  accept?: boolean;
}

export class ApproveAgentRunDto {
  @ApiPropertyOptional({
    description: 'URLs exatas das fontes registradas pela busca que o usuário quer indexar',
    type: [String],
    maxItems: 50,
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  @MaxLength(2048, { each: true })
  webSources?: string[];

  @ApiPropertyOptional({ description: 'Gravar o objetivo SMART do rascunho no projeto' })
  @IsOptional()
  @IsBoolean()
  smart?: boolean;

  @ApiPropertyOptional({ description: 'Gravar a WBS (exige aprovar o SMART junto)' })
  @IsOptional()
  @IsBoolean()
  wbs?: boolean;

  @ApiPropertyOptional({
    description: 'A WBS como o usuário a deixou na revisão; sem ela vale a do rascunho',
    type: [WBSNodeDto],
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => WBSNodeDto)
  wbsNodes?: WBSNodeDto[];

  @ApiPropertyOptional({
    description: 'Planejar as ondas a partir da WBS gravada (exige aprovar a WBS junto)',
  })
  @IsOptional()
  @IsBoolean()
  waves?: boolean;

  @ApiPropertyOptional({
    description: 'Gravar os vínculos da jornada com os pacotes (exige aprovar a WBS junto)',
  })
  @IsOptional()
  @IsBoolean()
  journey?: boolean;

  @ApiPropertyOptional({
    description: 'Posições, no rascunho, dos riscos que entram no projeto',
    type: [Number],
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsInt({ each: true })
  @Min(0, { each: true })
  risks?: number[];
}

export class DeepResearchStatusDto {
  @ApiProperty() available!: boolean;
  @ApiProperty({ type: String, nullable: true }) model!: string | null;
  @ApiProperty({ description: 'Reserva por pesquisa, em dólares' }) estimatedUsd!: number;
  @ApiProperty({ description: 'O que resta do teto diário de gasto com IA' }) remainingUsd!: number;
  @ApiPropertyOptional() reason?: string;
}

export class AgentStepStateDto {
  @ApiProperty() id!: string;
  @ApiProperty({ enum: ['pending', 'running', 'done', 'skipped', 'needs_attention', 'failed'] })
  status!: string;
  @ApiProperty() attempts!: number;
  @ApiProperty({ type: [String] }) violations!: string[];
  @ApiProperty({ type: [String] }) notes!: string[];
  @ApiPropertyOptional() error?: string;
}

export class AgentRunResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty() projectId!: string;
  @ApiProperty({
    enum: [
      'running',
      'ready',
      'needs_attention',
      'budget_exhausted',
      'failed',
      'interrupted',
      'approved',
      'discarded',
    ],
  })
  status!: string;
  @ApiProperty({ type: [AgentStepStateDto] }) steps!: AgentStepStateDto[];
  @ApiProperty({
    description:
      'Saída de cada etapa, por id (smart, wbs, journey, waves, balance, pace, risks, calibration)',
  })
  draft!: Record<string, unknown>;
  @ApiProperty({ type: [String], description: 'O que a aprovação já gravou no projeto' })
  applied!: string[];
  @ApiProperty({ description: 'Gasto acumulado: chamadas de IA e pesquisas fortes' })
  spent!: { calls: number; searches: number };
  @ApiProperty({ description: 'Teto de cada execução' }) limits!: {
    maxCalls: number;
    maxSearches: number;
  };
}
