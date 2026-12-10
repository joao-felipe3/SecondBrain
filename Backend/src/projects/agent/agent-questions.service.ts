import { Injectable, Logger } from '@nestjs/common';
import { AiOutputInvalidError, generateValidated } from '../../ai/guardrails/validated-generation';
import { buildAgentQuestionsPrompt } from '../../ai/prompts';
import { GeminiExecutorService } from '../../ai/services/core/gemini-executor.service';
import { RoutineService } from '../../routine/routine.service';
import { ProjectsService } from '../projects.service';
import { ProjectMaterialsService } from '../services/materials/project-materials.service';
import { MethodResearchService } from '../services/review/method-research.service';
import { describeSavedSmart } from './steps/saved-smart.util';

export interface AgentQuestion {
  question: string;
  /** vazio quando não há de onde sugerir */
  suggestedAnswer: string;
  /** de onde saiu a sugestão, montado pelo servidor; null sem sugestão apoiada */
  source: string | null;
}

export const MAX_AGENT_QUESTIONS = 5;
const SNIPPETS = 5;
const SNIPPET_CHARS = 900;

export const HOURS_QUESTION = 'Quantas horas por semana você consegue dedicar a este projeto?';
export const DEADLINE_QUESTION = 'Até quando você quer ter chegado ao resultado?';

/**
 * Antes de iniciar o agente: o que ainda falta saber para o objetivo SMART. Uma chamada de IA, nada é gravado. Horas
 * por semana e prazo são exigidos pela conferência do SMART, então viram pergunta por código se faltarem e a IA não
 * os pedir.
 */
@Injectable()
export class AgentQuestionsService {
  private readonly logger = new Logger(AgentQuestionsService.name);

  constructor(
    private readonly projects: ProjectsService,
    private readonly materials: ProjectMaterialsService,
    private readonly research: MethodResearchService,
    private readonly executor: GeminiExecutorService,
    private readonly routine: RoutineService,
  ) {}

  async questions(projectId: string): Promise<AgentQuestion[]> {
    const project = await this.projects.findOne(projectId);
    if (!project) return [];
    const smart = project.smartObjective;
    const description = [
      `Nome: ${project.name}`,
      `Descrição: ${project.description ?? ''}`,
      project.shortTermGoal && `Curto prazo: ${project.shortTermGoal}`,
      project.midTermGoal && `Médio prazo: ${project.midTermGoal}`,
      project.longTermGoal && `Longo prazo: ${project.longTermGoal}`,
    ]
      .filter(Boolean)
      .join('\n');

    const snippets = await this.materials.retrieve(
      projectId,
      `${project.name} ${project.description ?? ''} objetivo conteúdo prova prazo`,
      SNIPPETS,
    );
    const web = await this.research.contextFor(projectId, 'method');
    const references = snippets.map((s) => ({
      label: `${s.materialName}, p.${s.page}`,
      text: s.text.slice(0, SNIPPET_CHARS),
    }));
    if (web) references.push({ label: 'pesquisa na web sobre o método', text: web.text });

    let asked: { question: string; suggestedAnswer?: string; source?: number }[] = [];
    try {
      const result = await generateValidated(
        this.executor,
        'projects.agent-questions',
        buildAgentQuestionsPrompt({
          project: description,
          smart: smart ? describeSavedSmart(smart) : '',
          references: references.map((r) => r.text),
        }),
        { responseMimeType: 'application/json', maxOutputTokens: 2048, temperature: 0.3 },
      );
      asked = result.questions ?? [];
    } catch (error) {
      if (!(error instanceof AiOutputInvalidError)) throw error;
      this.logger.warn(`Perguntas fora do formato: ${error.issues}`);
    }

    const questions: AgentQuestion[] = asked.slice(0, MAX_AGENT_QUESTIONS).map((q) => {
      const suggestedAnswer = q.suggestedAnswer?.trim() ?? '';
      return {
        question: q.question.trim(),
        suggestedAnswer,
        source: suggestedAnswer ? (references[Number(q.source) - 1]?.label ?? null) : null,
      };
    });

    const mentions = (pattern: RegExp) => questions.some((q) => pattern.test(q.question));
    if (!(Number(smart?.weeklyHours) > 0) && !mentions(/hora/i)) {
      questions.push({ question: HOURS_QUESTION, ...(await this.hoursSuggestion()) });
    }
    if (!smart?.deadline && !smart?.temporal && !mentions(/prazo|até quando|data/i)) {
      questions.push({ question: DEADLINE_QUESTION, suggestedAnswer: '', source: null });
    }
    return questions;
  }

  /**
   * Sugestão para as horas por semana a partir da Rotina Invisível (Fase 9): o que sobra livre, descontada a folga.
   * É um teto para todos os projetos juntos, e o usuário ajusta. Sem rotina cadastrada, sem sugestão.
   */
  private async hoursSuggestion(): Promise<{ suggestedAnswer: string; source: string | null }> {
    const none = { suggestedAnswer: '', source: null };
    try {
      const today = new Date().toISOString().slice(0, 10); // 7 dias seguidos cobrem a semana toda, qualquer que seja o início
      const week = await this.routine.weekly(undefined, today);
      if (!week.hasRoutine || !(week.hours > 0)) return none;
      return {
        suggestedAnswer: `Até ${week.hours} horas por semana (é o que a sua rotina deixa livre, já com folga, somando todos os projetos).`,
        source: 'sua rotina',
      };
    } catch (error) {
      this.logger.warn(`Sem sugestão de horas pela rotina: ${String(error)}`);
      return none;
    }
  }
}
