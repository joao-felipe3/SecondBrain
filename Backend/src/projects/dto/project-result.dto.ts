import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class ResultTopicDto {
  @IsString()
  @MaxLength(120)
  name!: string;

  @IsNumber()
  @Min(0)
  @Max(100)
  scorePct!: number;
}

/** Resultado informado pelo usuário: nota de simulado, prova, lista de exercícios. */
export class CreateProjectResultDto {
  @IsIn(['simulado', 'prova', 'exercicio', 'outro'])
  kind!: 'simulado' | 'prova' | 'exercicio' | 'outro';

  @IsString()
  @MaxLength(120)
  title!: string;

  /** Aproveitamento geral, de 0 a 100 */
  @IsNumber()
  @Min(0)
  @Max(100)
  scorePct!: number;

  /** AAAA-MM-DD; sem data, é hoje */
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  date?: string;

  /** Onde acertou e errou, quando o usuário sabe */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => ResultTopicDto)
  topics?: ResultTopicDto[];

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

/** O que o usuário decidiu na revisão do plano: ids das mudanças aceitas e recusadas. */
export class DecidePlanReviewDto {
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  accepted!: string[];

  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  rejected!: string[];
}

export class PlanResearchDto {
  /** O que pesquisar: o método (padrão), os motivos reais de falha ou os requisitos legais */
  @IsOptional()
  @IsIn(['method', 'premortem'])
  kind?: 'method' | 'premortem';

  /** O objetivo SMART em texto, quando o projeto ainda não o guardou */
  @IsOptional()
  @IsString()
  @MaxLength(1500)
  objective?: string;
}

export class CreateNormsTaskDto {
  @IsArray()
  @ArrayMaxSize(15)
  @IsString({ each: true })
  items!: string[];

  @IsOptional()
  @IsString()
  @MaxLength(120)
  title?: string;
}
