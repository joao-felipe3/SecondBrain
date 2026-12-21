import { Injectable, Logger } from '@nestjs/common';
import { GeminiExecutorService } from '../core/gemini-executor.service';
import {
  buildTaskEnrichPrompt,
  type TaskEnrichPromptParams,
} from '../../prompts/tasks/task-enrich.prompts';
import { generateValidated } from '../../guardrails/validated-generation';
import { sanitizeSteps } from './split-steps-ai.service';

export interface TaskEnrichResult {
  description: string;
  successCriteria: string;
  definitionOfDone: string;
  steps: string[];
  source: 'ai' | 'fallback';
}

export function buildTaskEnrichFallback(params: TaskEnrichPromptParams): TaskEnrichResult {
  const title = params.name.trim() || 'Tarefa';
  const baseDescription = params.description?.trim();

  let steps: string[];
  if (params.effectiveType === 'habit') {
    steps = [
      `Preparar o ambiente para "${title}"`,
      `Executar o hábito "${title}" sem distrações`,
      'Registrar a conclusão e observar como foi',
    ];
  } else if (params.effectiveType === 'quick') {
    steps = [
      `Abrir ou separar o necessário para "${title}"`,
      `Executar "${title}" em um único bloco curto`,
      'Confirmar que está pronto e marcar como concluído',
    ];
  } else if (params.effectiveType === 'complex') {
    steps = [
      `Revisar o escopo e requisitos de "${title}"`,
      'Dividir a entrega em um primeiro avanço verificável',
      `Executar a parte principal de "${title}"`,
      'Validar resultado contra o critério de sucesso e encerrar',
    ];
  } else {
    steps = [
      `Reunir o contexto necessário para "${title}"`,
      `Executar "${title}"`,
      'Revisar a entrega e confirmar o critério de sucesso',
    ];
  }

  const description =
    baseDescription ||
    (params.kind === 'upkeep'
      ? `Concluir "${title}" para manter a rotina e o ambiente em ordem.`
      : `Avançar em "${title}" com foco em uma entrega objetiva e verificável.`);

  const successCriteria =
    params.successCriteria?.trim() ||
    (params.effectiveType === 'habit'
      ? `Hábito "${title}" executado hoje e registrado.`
      : `"${title}" entregue sem pendências abertas.`);

  const definitionOfDone =
    params.definitionOfDone?.trim() ||
    `Todos os passos essenciais de "${title}" concluídos e revisados.`;

  return {
    description,
    successCriteria,
    definitionOfDone,
    steps,
    source: 'fallback',
  };
}

@Injectable()
export class TaskEnrichAiService {
  private readonly logger = new Logger(TaskEnrichAiService.name);

  constructor(private readonly geminiExecutor: GeminiExecutorService) {}

  async enrich(params: TaskEnrichPromptParams): Promise<TaskEnrichResult> {
    try {
      const parsed = await generateValidated(
        this.geminiExecutor,
        'tasks.enrich',
        buildTaskEnrichPrompt(params),
        {
          responseMimeType: 'application/json',
          maxOutputTokens: 700,
          temperature: 0.35,
        },
      );

      const fallback = buildTaskEnrichFallback(params);
      const description = parsed.description?.trim() || fallback.description;
      const successCriteria = parsed.successCriteria?.trim() || fallback.successCriteria;
      const definitionOfDone = parsed.definitionOfDone?.trim() || fallback.definitionOfDone;
      const steps = sanitizeSteps(parsed.steps, []);

      return {
        description,
        successCriteria,
        definitionOfDone,
        steps: steps.length > 0 ? steps : fallback.steps,
        source: 'ai',
      };
    } catch (error) {
      this.logger.warn(
        `Enriquecimento de tarefa via fallback local: ${(error as Error)?.message ?? String(error)}`,
      );
      return buildTaskEnrichFallback(params);
    }
  }
}
