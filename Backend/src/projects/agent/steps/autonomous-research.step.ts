import { Injectable, Logger } from '@nestjs/common';
import { MethodResearchService } from '../../services/review/method-research.service';
import { fetchWebPageText } from '../../services/materials/web-source-fetch.util';
import type { AgentStep, AgentStepContext } from '../agent.types';
import { SMART_STEP_ID } from './smart.step';

export const AUTONOMOUS_RESEARCH_STEP_ID = 'autonomousResearch';
export const MAX_GUIDE_SOURCES_PER_RUN = 50;
export const MAX_CONCURRENT_WEB_SOURCE_FETCHES = 3;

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
  deep?: boolean;
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** Busca uma trilha e páginas candidatas; nada entra no índice antes da aprovação do usuário. */
@Injectable()
export class AutonomousResearchStep implements AgentStep {
  readonly id = AUTONOMOUS_RESEARCH_STEP_ID;
  readonly advisory = true;
  private readonly logger = new Logger(AutonomousResearchStep.name);

  constructor(private readonly research: MethodResearchService) {}

  enabled(ctx: AgentStepContext): boolean {
    return ctx.input.useAutonomousResearch === true || ctx.input.useDeepResearch === true;
  }

  async run(ctx: AgentStepContext): Promise<AutonomousResearchOutput> {
    const smart = ctx.draft[SMART_STEP_ID] as { summary?: string } | undefined;
    const deep = ctx.input.useDeepResearch === true;
    const result = await this.research.research(ctx.projectId, {
      kind: 'curriculum',
      objective: smart?.summary,
      ...(deep ? { deep: true } : {}),
    });
    const cachedPages = new Map((result.webContent ?? []).map((page) => [page.url, page]));
    const newPages: Array<{ title: string; url: string; text: string }> = [];
    const uniqueSources = new Map<string, (typeof result.sources)[number]>();
    for (const source of result.sources) {
      try {
        const parsed = new URL(source.url);
        if (!['http:', 'https:'].includes(parsed.protocol)) continue;
        parsed.hash = '';
        for (const key of [...parsed.searchParams.keys()]) {
          if (/^(utm_|gclid$|fbclid$)/i.test(key)) parsed.searchParams.delete(key);
        }
        const key = parsed.toString().replace(/\/$/, '');
        if (!uniqueSources.has(key)) uniqueSources.set(key, source);
      } catch {
        // A URL que não veio registrada como endereço web válido não vira fonte candidata.
      }
    }
    const candidates = [...uniqueSources.values()]
      .filter(({ url }) => {
        try {
          return ['http:', 'https:'].includes(new URL(url).protocol);
        } catch {
          return false;
        }
      })
      .slice(0, MAX_GUIDE_SOURCES_PER_RUN);
    const sources: AutonomousResearchSource[] = [];
    // Limita a pressão de rede mantendo a ordem retornada pela busca.
    for (let start = 0; start < candidates.length; start += MAX_CONCURRENT_WEB_SOURCE_FETCHES) {
      const batch = await Promise.all(
        candidates
          .slice(start, start + MAX_CONCURRENT_WEB_SOURCE_FETCHES)
          .map(async ({ title, url }) => {
            const cached = cachedPages.get(url);
            if (cached) return cached;
            try {
              const page = await fetchWebPageText(url);
              newPages.push({ title, url, text: page.text });
              return { title, url, text: page.text } satisfies AutonomousResearchSource;
            } catch (error) {
              this.logger.warn(`Falha ao indexar ${new URL(url).hostname}: ${messageOf(error)}`);
              return { title, url, error: messageOf(error) } satisfies AutonomousResearchSource;
            }
          }),
      );
      sources.push(...batch);
    }
    if (newPages.length) await this.research.cacheWebContent(ctx.projectId, 'curriculum', newPages);
    return { summary: result.method, sources, cached: result.cached, ...(deep ? { deep: true } : {}) };
  }
}
