import { Injectable, Logger } from '@nestjs/common';
import { GeminiService } from '../../../ai/services/core/gemini.service';
import { buildSliceGoalsPrompt, SliceGoalsPromptPackage } from '../../../ai/prompts';
import { generateValidated } from '../../../ai/guardrails/validated-generation';
import { getWbsGenerationModelOverride } from '../drafts/utils/draft-generation-helpers.util';

/** Pacotes por chamada: a resposta é curta (só objetivos), mas lotes menores falham menos. */
const PACKAGES_PER_CALL = 12;

export interface DescribeSlicesParams {
  projectName: string;
  projectSummary?: string;
  /** Pacotes com 2+ fatias, já agrupados na ordem da WBS. */
  packages: Array<SliceGoalsPromptPackage & { branchKey: string }>;
}

@Injectable()
export class RollingWaveAIService {
  private readonly logger = new Logger(RollingWaveAIService.name);

  constructor(private readonly geminiService: GeminiService) {}

  /**
   * Objetivo de cada fatia, por pacote (id do pacote → objetivos em ordem).
   * Pacotes cuja resposta falhar ou vier com quantidade errada ficam de fora; quem chama
   * mantém o objetivo provisório ("Parte n/m") para eles.
   */
  async describeSlices(params: DescribeSlicesParams): Promise<Map<string, string[]>> {
    const goals = new Map<string, string[]>();
    for (const batch of this.buildBatches(params.packages)) {
      try {
        const prompt = buildSliceGoalsPrompt({
          projectName: params.projectName,
          projectSummary: params.projectSummary,
          packages: batch,
        });
        // saída fora do formato ganha uma nova tentativa; se falhar de novo, o lote fica com o objetivo provisório
        const parsed = await generateValidated(this.geminiService, 'projects.slice-goals', prompt, {
          model: getWbsGenerationModelOverride(),
          responseMimeType: 'application/json',
          temperature: 0.3,
        });
        const expected = new Map(batch.map((p) => [p.id, p.sliceHours.length]));
        for (const item of parsed.packages) {
          const id = typeof item?.id === 'string' ? item.id : '';
          const list = Array.isArray(item?.goals)
            ? item.goals.map((g) => (typeof g === 'string' ? g.trim() : '')).filter(Boolean)
            : [];
          if (expected.has(id) && list.length === expected.get(id)) {
            goals.set(
              id,
              list.map((g) => (g.length > 160 ? `${g.slice(0, 157)}...` : g)),
            );
          }
        }
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : String(error);
        this.logger.warn(`[describeSlices] lote de ${batch.length} pacotes falhou: ${msg}`);
      }
    }
    return goals;
  }

  /** Lotes por frente de trabalho (ramo de nível 1), com no máximo PACKAGES_PER_CALL pacotes. */
  private buildBatches(
    packages: DescribeSlicesParams['packages'],
  ): Array<DescribeSlicesParams['packages']> {
    const byBranch = new Map<string, DescribeSlicesParams['packages']>();
    for (const pkg of packages) {
      const list = byBranch.get(pkg.branchKey) ?? [];
      list.push(pkg);
      byBranch.set(pkg.branchKey, list);
    }
    const batches: Array<DescribeSlicesParams['packages']> = [];
    for (const list of byBranch.values()) {
      for (let i = 0; i < list.length; i += PACKAGES_PER_CALL) {
        batches.push(list.slice(i, i + PACKAGES_PER_CALL));
      }
    }
    return batches;
  }
}
