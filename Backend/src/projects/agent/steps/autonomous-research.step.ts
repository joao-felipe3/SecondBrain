import { Injectable, Logger } from '@nestjs/common';
import { MethodResearchService, type WebPage } from '../../services/review/method-research.service';
import { fetchWebPageText } from '../../services/materials/web-source-fetch.util';
import { recommendSources } from '../utils/recommend-sources.util';
import type { AgentStep, AgentStepContext } from '../agent.types';
import { SMART_STEP_ID } from './smart.step';

export const AUTONOMOUS_RESEARCH_STEP_ID = 'autonomousResearch';
export const MAX_GUIDE_SOURCES_PER_RUN = 50;
export const MAX_CONCURRENT_WEB_SOURCE_FETCHES = 3;

export interface AutonomousResearchSource {
  /** Copiados da busca, nunca do texto da IA; a URL é a da página, e não a do redirecionamento, que expira. */
  title: string;
  url: string;
  text?: string;
  error?: string;
  /** Uma das 3 a 5 principais: vem primeiro na lista e é a que a WBS lê */
  recommended?: boolean;
}

export interface AutonomousResearchOutput {
  summary: string;
  sources: AutonomousResearchSource[];
  cached: boolean;
  deep?: boolean;
  /** Por que a pesquisa parou antes do fim */
  warning?: string;
}

/** `mentions`: quantas vezes a pesquisa citou a página. */
type ReadSource = AutonomousResearchSource & { finalUrl?: string; mentions?: number };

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
    const newPages: WebPage[] = [];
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
    const read: ReadSource[] = [];
    // Limita a pressão de rede mantendo a ordem retornada pela busca.
    for (let start = 0; start < candidates.length; start += MAX_CONCURRENT_WEB_SOURCE_FETCHES) {
      const batch = await Promise.all(
        candidates
          .slice(start, start + MAX_CONCURRENT_WEB_SOURCE_FETCHES)
          .map(async ({ title, url, mentions }) => {
            const cached = cachedPages.get(url);
            if (cached) return { ...cached, mentions };
            try {
              const page = await fetchWebPageText(url);
              const found = {
                title,
                url,
                text: page.text,
                ...(page.finalUrl ? { finalUrl: page.finalUrl } : {}),
              };
              newPages.push(found);
              return { ...found, mentions };
            } catch (error) {
              this.logger.warn(`Falha ao indexar ${new URL(url).hostname}: ${messageOf(error)}`);
              const { finalUrl } = error as { finalUrl?: string };
              return {
                title,
                url,
                error: messageOf(error),
                ...(finalUrl ? { finalUrl } : {}),
                mentions,
              };
            }
          }),
      );
      read.push(...batch);
    }
    if (newPages.length) await this.research.cacheWebContent(ctx.projectId, 'curriculum', newPages);
    return {
      summary: result.method,
      sources: this.orderSources(read, smart?.summary ?? ''),
      cached: result.cached,
      ...(deep ? { deep: true } : {}),
      ...(result.warning ? { warning: result.warning } : {}),
    };
  }

  /** O aviso da pesquisa incompleta vira nota da etapa. */
  verify(output: unknown): string[] {
    const { warning } = output as AutonomousResearchOutput;
    return warning ? [warning] : [];
  }

  /** Junta a mesma página achada por buscas diferentes e põe as principais na frente. */
  private orderSources(read: ReadSource[], objective: string): AutonomousResearchSource[] {
    const pages = new Map<string, ReadSource & { mentions: number }>();
    for (const source of read) {
      const key = source.finalUrl ?? source.url;
      const known = pages.get(key);
      const mentions = source.mentions ?? 1;
      if (known) known.mentions += mentions;
      else pages.set(key, { ...source, mentions });
    }
    const all = [...pages.values()];
    const best = recommendSources(all, objective);
    const plain = ({ title, url, finalUrl, text, error }: ReadSource) => ({
      title,
      url: finalUrl ?? url,
      ...(text ? { text } : {}),
      ...(error ? { error } : {}),
    });
    return [
      ...best.map((source) => ({ ...plain(source), recommended: true })),
      ...all.filter((source) => !best.includes(source)).map(plain),
    ];
  }
}
