import { Injectable } from '@nestjs/common';
import { MethodResearchService } from '../../services/review/method-research.service';
import { fetchWebPageText } from '../../services/materials/web-source-fetch.util';
import type { AgentStep, AgentStepContext } from '../agent.types';
import { SMART_STEP_ID } from './smart.step';

export const AUTONOMOUS_RESEARCH_STEP_ID = 'autonomousResearch';
export const MAX_GUIDE_SOURCES_PER_RUN = 5;

export interface AutonomousResearchSource {
  /** Título e URL são copiados diretamente dos resultados de grounding. */
  title: string;
  url: string;
  text?: string;
  error?: string;
}

export interface AutonomousResearchOutput {
  summary: string;
  sources: AutonomousResearchSource[];
  cached: boolean;
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** Busca uma trilha e páginas candidatas; nada entra no índice antes da aprovação do usuário. */
@Injectable()
export class AutonomousResearchStep implements AgentStep {
  readonly id = AUTONOMOUS_RESEARCH_STEP_ID;
  readonly advisory = true;

  constructor(private readonly research: MethodResearchService) {}

  enabled(ctx: AgentStepContext): boolean {
    return ctx.input.useAutonomousResearch === true;
  }

  async run(ctx: AgentStepContext): Promise<AutonomousResearchOutput> {
    const smart = ctx.draft[SMART_STEP_ID] as { summary?: string } | undefined;
    const result = await this.research.research(ctx.projectId, {
      kind: 'curriculum',
      objective: smart?.summary,
    });
    // Limite também o tráfego de saída: uma execução baixa no máximo cinco páginas.
    const sources = await Promise.all(
      result.sources.slice(0, MAX_GUIDE_SOURCES_PER_RUN).map(async ({ title, url }) => {
        try {
          const page = await fetchWebPageText(url);
          return { title, url, text: page.text } satisfies AutonomousResearchSource;
        } catch (error) {
          return { title, url, error: messageOf(error) } satisfies AutonomousResearchSource;
        }
      }),
    );
    return { summary: result.method, sources, cached: result.cached };
  }
}
