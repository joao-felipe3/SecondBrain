import { IsArray, IsInt, IsNotEmpty, IsOptional, IsString } from 'class-validator';

/** Esforço que a meta exige, estimado pela IA (horas de dedicação efetiva). */
export class SmartEffortDto {
  minHours!: number;
  likelyHours!: number;
  maxHours!: number;
  basis!: string;
}

export class SmartObjectiveDto {
  specific!: string;
  measurable!: string;
  achievable!: string;
  relevant!: string;
  temporal!: string;
  weeklyHours?: number;
  summary!: string;
  risks!: string[];
  /** Esforço estimado para a meta; vira o orçamento da WBS */
  effort?: SmartEffortDto;
  /** Horas que cabiam até o prazo pedido (semanas × horas semanais) */
  capacityHours?: number;
  /** Prazo que o usuário pediu (ISO) */
  requestedDeadline?: string;
  /** Prazo final adotado (ISO): o pedido se cabe, senão o realista pelo esforço */
  deadline?: string;
  /** true quando o prazo pedido não comportava o esforço e foi substituído pelo realista */
  deadlineAdjusted?: boolean;
}

/*
 * DTOs de ENTRADA do planejamento com IA. O ValidationPipe global usa `whitelist: true`, que
 * remove do corpo qualquer propriedade sem decorador do class-validator. Sem os decoradores
 * abaixo, o serviço recebia tudo vazio e a IA gerava perguntas e sugestões sem contexto.
 */
export class CatchballRequestDto {
  @IsString()
  @IsNotEmpty()
  projectName!: string;

  /** Pode ser vazia: o projeto nem sempre tem descrição */
  @IsString()
  projectDescription!: string;

  @IsOptional()
  @IsString()
  shortTermGoal?: string;

  @IsOptional()
  @IsString()
  midTermGoal?: string;

  @IsOptional()
  @IsString()
  longTermGoal?: string;

  /**
   * Trechos dos materiais do projeto. Sem decorator de propósito: o servidor preenche (o `whitelist` do
   * ValidationPipe descarta o que o cliente mandar), para o texto não vir de fora.
   */
  materialsContext?: string;
}

export class CatchballResponseDto {
  questions!: string[];
  conversationId!: string;
}

export class RefineObjectiveDto {
  @IsString()
  conversationId!: string;

  @IsArray()
  @IsString({ each: true })
  answers!: string[];
}

export class SuggestAnswerDto {
  @IsString()
  conversationId!: string;

  @IsInt()
  questionIndex!: number;

  @IsString()
  @IsNotEmpty()
  question!: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  previousAnswers?: string[];

  /** Contexto do projeto enviado pelo cliente; usado quando a conversa não está mais na memória do servidor */
  @IsOptional()
  @IsString()
  projectContext?: string;
}

export class PlanWithAIResponseDto {
  smart!: SmartObjectiveDto;
  nextPhase!: string;
}
