import { BadGatewayException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { GeminiService } from '../../../ai/services/core/gemini.service';
import { buildYearlyGoalsPrompt } from '../../../ai/prompts';
import { ProjectDocument } from '../../schemas/project.schema';
import { extractJsonObject } from '../wbs/utils/json-parser.util';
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
    @InjectModel('Project') private readonly projectModel: Model<ProjectDocument>,
    private readonly paceService: PaceService,
    private readonly geminiService: GeminiService,
  ) {}

  async suggest(projectId: string): Promise<{ suggestions: YearlyGoalSuggestion[] }> {
    // getYearlyPlan já valida o id e a existência do projeto
    const plan = await this.paceService.getYearlyPlan(projectId);
    const targets = plan.filter((y) => y.state !== 'past' && !y.goal);
    if (targets.length === 0) return { suggestions: [] };

    const project = await this.projectModel.findById(projectId).lean();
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

    const response = await this.geminiService.generateContent(prompt, {
      responseMimeType: 'application/json',
      temperature: 0.4,
      maxOutputTokens: 8192,
    });

    const wanted = new Set(targets.map((y) => y.year));
    const found = new Map<number, string>();
    try {
      const parsed = extractJsonObject<{ goals?: Array<{ year?: unknown; goal?: unknown }> }>(response);
      for (const entry of parsed.goals ?? []) {
        const year = Number(entry?.year);
        const goal = typeof entry?.goal === 'string' ? entry.goal.trim() : '';
        if (wanted.has(year) && goal && !found.has(year)) {
          found.set(year, goal.slice(0, MAX_GOAL_LENGTH));
        }
      }
    } catch (error) {
      this.logger.warn(`Sugestão de metas ilegível: ${(error as Error).message}`);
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
