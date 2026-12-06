import { BadGatewayException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ProjectRepository } from '../../repositories/project.repository';

import { GeminiService } from '../../../ai/services/core/gemini.service';
import { buildYearlyGoalsPrompt } from '../../../ai/prompts';
import { AiOutputInvalidError, generateValidated } from '../../../ai/guardrails/validated-generation';
import { PaceService } from './pace.service';

export interface YearlyGoalSuggestion {
  year: number;
  goal: string;
}

/** Campos do projeto que dão contexto à IA */
interface DescribedProject {
  name?: string;
  description?: string;
  shortTermGoal?: string;
  midTermGoal?: string;
  longTermGoal?: string;
  smartObjective?: { summary?: string; measurable?: string };
}

/** Frentes de cada ano enviadas para a IA */
const PACKAGES_PER_YEAR = 6;
const MAX_GOAL_LENGTH = 200;

/** IA para "Metas por Ano": só propõe; quem grava é a pessoa, meta por meta */
@Injectable()
export class YearlyGoalSuggestionService {
  private readonly logger = new Logger(YearlyGoalSuggestionService.name);

  constructor(
    private readonly projects: ProjectRepository,
    private readonly paceService: PaceService,
    private readonly geminiService: GeminiService,
  ) {}

  async suggest(projectId: string): Promise<{ suggestions: YearlyGoalSuggestion[] }> {
    // getYearlyPlan já valida o id e a existência do projeto
    const plan = await this.paceService.getYearlyPlan(projectId);
    const targets = plan.filter((y) => y.state !== 'past' && !y.goal);
    if (targets.length === 0) return { suggestions: [] };

    const project = await this.projects.findById(projectId);
    if (!project) throw new NotFoundException('Projeto não encontrado');

    const prompt = buildYearlyGoalsPrompt({
      context: this.describe(project),
      years: targets.map((y) => ({
        year: y.year,
        hours: y.plannedHours,
        packages: y.packages.slice(0, PACKAGES_PER_YEAR).map((p) => p.name),
        milestones: y.milestones.map((m) => `${m.label} (${m.date.slice(0, 10)})`),
      })),
      written: plan.filter((y) => y.goal).map((y) => ({ year: y.year, goal: String(y.goal) })),
    });

    const wanted = new Set(targets.map((y) => y.year));
    const found = new Map<number, string>();
    try {
      const parsed = await generateValidated(this.geminiService, 'projects.yearly-goals', prompt, {
        responseMimeType: 'application/json',
        temperature: 0.4,
        maxOutputTokens: 8192,
      });
      for (const entry of parsed.goals) {
        const year = entry.year;
        const goal = entry.goal.trim();
        if (wanted.has(year) && goal && !found.has(year)) {
          found.set(year, goal.slice(0, MAX_GOAL_LENGTH));
        }
      }
    } catch (error) {
      // falha da chamada (crédito, limite) sobe como antes; só a saída ilegível vira o 502 abaixo
      if (!(error instanceof AiOutputInvalidError)) throw error;
      this.logger.warn(`Sugestão de metas ilegível: ${error.issues}`);
    }
    if (found.size === 0) {
      throw new BadGatewayException('A IA não conseguiu sugerir metas agora. Tente novamente.');
    }

    return {
      suggestions: [...found].sort((a, b) => a[0] - b[0]).map(([year, goal]) => ({ year, goal })),
    };
  }

  private describe(project: DescribedProject): string {
    const smart = project.smartObjective;
    return [
      ['Nome', project.name],
      ['Objetivo', smart?.summary || project.description],
      ['Como medir', smart?.measurable],
      ['Curto prazo', project.shortTermGoal],
      ['Médio prazo', project.midTermGoal],
      ['Longo prazo', project.longTermGoal],
    ]
      .filter(([, value]) => value?.trim())
      .map(([label, value]) => `${label}: ${value}`)
      .join('\n');
  }
}
