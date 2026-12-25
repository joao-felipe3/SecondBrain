import { Injectable } from '@nestjs/common';
import { GeminiExecutorService } from '../core/gemini-executor.service';
import { extractJsonObject } from '../../guardrails/json-output';
import { getPrompt } from '../../registry/prompt-registry';
import { sanitizeAiValue } from '../../guardrails/sanitize-output';

type DependencyPromptId = 'tasks.dependencies' | 'tasks.dependencies-inter-leaf';

/** Uma dependência sugerida pela IA, já com os ids em texto; quem chama confere se as tarefas existem. */
export interface InferredDependency {
  taskId: string;
  dependsOnTaskId: string;
  relationship: string;
  reason?: string;
  confidence?: number;
}

@Injectable()
export class DependencyAiService {
  constructor(private readonly geminiExecutor: GeminiExecutorService) {}

  /**
   * Dependências inferidas pela IA. A validação usa o esquema do registro, mas a nova tentativa não é a genérica: quem
   * chama (`DependencyInferenceService`) já repete com menos arestas e menos tokens quando a resposta falha.
   */
  async inferDependencies(params: {
    prompt: string;
    maxOutputTokens: number;
    model?: string;
    promptId?: DependencyPromptId;
  }): Promise<InferredDependency[]> {
    const { prompt, maxOutputTokens, model } = params;
    const promptId = params.promptId ?? 'tasks.dependencies';
    const response = await this.geminiExecutor.generateContent(prompt, {
      model,
      responseMimeType: 'application/json',
      maxOutputTokens,
      temperature: 0.2,
      promptId,
    });

    const parsed = extractJsonObject<Record<string, unknown>>(response);
    const validated = getPrompt(promptId).output.parse(sanitizeAiValue(parsed));

    const rawDeps = validated.dependencies || [];
    return rawDeps.map((dep) => {
      if (Array.isArray(dep)) {
        return {
          taskId: String(dep[0] || '').trim(),
          dependsOnTaskId: String(dep[1] || '').trim(),
          relationship: String(dep[2] || 'FINISH_TO_START').trim(),
        };
      }
      return {
        taskId: String(dep.taskId || '').trim(),
        dependsOnTaskId: String(dep.dependsOnTaskId || '').trim(),
        relationship: String(dep.relationship || 'FINISH_TO_START').trim(),
        reason: dep.reason ? String(dep.reason).trim() : undefined,
        confidence: typeof dep.confidence === 'number' ? dep.confidence : undefined,
      };
    });
  }
}
