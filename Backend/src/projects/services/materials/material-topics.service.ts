import { Injectable, Logger } from '@nestjs/common';
import { GeminiExecutorService } from '../../../ai/services/core/gemini-executor.service';
import { generateValidated } from '../../../ai/guardrails/validated-generation';
import { buildExamTopicsPrompt } from '../../../ai/prompts';
import { ProjectMaterialsService } from './project-materials.service';

/** Extrai por IA os tópicos que cada prova antiga cobra. Uma chamada por prova, guardada no material. */
@Injectable()
export class MaterialTopicsService {
  private readonly logger = new Logger(MaterialTopicsService.name);

  constructor(
    private readonly materials: ProjectMaterialsService,
    private readonly executor: GeminiExecutorService,
  ) {}

  /** Preenche os tópicos das provas que ainda não têm. Falha de IA não derruba a geração: a prova fica sem tópicos. */
  async ensureTopics(projectId: string): Promise<void> {
    const pending = await this.materials.examsWithoutTopics(projectId);
    for (const exam of pending) {
      if (!exam.text.trim()) continue;
      try {
        const result = await generateValidated(
          this.executor,
          'projects.exam-topics',
          buildExamTopicsPrompt({ name: exam.name, text: exam.text }),
          { responseMimeType: 'application/json', maxOutputTokens: 1200, temperature: 0.1 },
        );
        await this.materials.saveTopics(exam.id, result.topics);
      } catch (error) {
        this.logger.warn(
          `Sem tópicos para o material ${exam.id}: ${(error as Error)?.message ?? error}`,
        );
      }
    }
  }
}
