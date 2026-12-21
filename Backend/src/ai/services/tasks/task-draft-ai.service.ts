import { Injectable, Logger } from '@nestjs/common';
import { GeminiExecutorService } from '../core/gemini-executor.service';
import {
  buildTaskDraftPrompt,
  type TaskDraftPromptParams,
} from '../../prompts/tasks/task-draft.prompts';
import { generateValidated } from '../../guardrails/validated-generation';
import { sanitizeSteps } from './split-steps-ai.service';

export type TaskDraftFrequency = 'daily' | 'weekdays' | 'weekly' | 'biweekly' | 'monthly';

export interface TaskDraftResult {
  description: string;
  successCriteria: string;
  definitionOfDone: string;
  deadline: string; // YYYY-MM-DD
  difficult: number; // 1..4
  priority: number; // 1..4
  kind: 'quest' | 'upkeep';
  pillar?: 'sleep' | 'food' | 'order';
  isHabit: boolean;
  frequency?: TaskDraftFrequency;
  checklist: string[];
  pertOptimisticMinutes: number;
  pertMostLikelyMinutes: number;
  pertPessimisticMinutes: number;
  pertExpectedMinutes: number;
  pomodorosPlanned: number; // 1..6 derived from PERT
  source: 'ai' | 'fallback';
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function normalizePert(o: unknown, m: unknown, p: unknown, fbO: number, fbM: number, fbP: number) {
  const opt = Math.max(5, Math.round(Number(o) || fbO));
  let likely = Math.max(5, Math.round(Number(m) || fbM));
  let pess = Math.max(5, Math.round(Number(p) || fbP));
  if (likely < opt) likely = opt;
  if (pess < likely) pess = likely;
  const expected = Math.round((opt + 4 * likely + pess) / 6);
  const pomodorosPlanned = Math.max(1, Math.min(6, Math.ceil(expected / 25)));
  return {
    pertOptimisticMinutes: opt,
    pertMostLikelyMinutes: likely,
    pertPessimisticMinutes: pess,
    pertExpectedMinutes: expected,
    pomodorosPlanned,
  };
}

function normalizeDeadline(raw: unknown, todayIso: string): string {
  if (typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) {
    const clean = raw.trim();
    return clean >= todayIso ? clean : todayIso;
  }
  return todayIso;
}

const UPKEEP_RE =
  /\b(lavar|lou[çc]a|limpar|faxina|arrumar|cozinhar|almo[çc]o|jantar|mercado|compras|dormir|sono|lixo|roupa|cachorro|coc[ôo]|banho|sa[úu]de|rem[ée]dio|organizar casa)\b/i;
const SLEEP_RE = /\b(dormir|sono|cochilo|cama|descansar)\b/i;
const FOOD_RE =
  /\b(cozinhar|comida|almo[çc]o|jantar|caf[ée]|refei[çc][ãa]o|marmita|mercado|dieta|água)\b/i;
const HABIT_RE =
  /\b(todo dia|di[áa]ri|rotina|h[áa]bito|lavar lou[çc]a|tirar (o )?coc[ôo]|meditar|treinar|academia|exerc[íi]cio|ler|estudar ingl[êe]s|beber [áa]gua)\b/i;

export function buildTaskDraftFallback(params: TaskDraftPromptParams): TaskDraftResult {
  const title = params.title.trim() || 'Tarefa';
  const isUpkeep = UPKEEP_RE.test(title);
  const kind: 'quest' | 'upkeep' = isUpkeep ? 'upkeep' : 'quest';
  const pillar: 'sleep' | 'food' | 'order' | undefined = isUpkeep
    ? SLEEP_RE.test(title)
      ? 'sleep'
      : FOOD_RE.test(title)
        ? 'food'
        : 'order'
    : undefined;
  const isHabit = HABIT_RE.test(title);
  const pert = isUpkeep ? normalizePert(15, 25, 40, 15, 25, 40) : normalizePert(25, 45, 75, 25, 45, 75);

  const checklist = isUpkeep
    ? [
        `Separar o material necessário para "${title}"`,
        `Executar "${title}" até o fim`,
        'Guardar os itens e deixar o ambiente em ordem',
      ]
    : [
        `Revisar o objetivo e contexto de "${title}"`,
        `Executar a parte principal de "${title}"`,
        'Validar a entrega contra o critério de sucesso',
      ];

  return {
    description:
      params.existingDescription?.trim() ||
      (isUpkeep
        ? `Concluir "${title}" para manter a rotina e o ambiente em ordem.`
        : `Avançar em "${title}" com foco em uma entrega objetiva e verificável.`),
    successCriteria: isHabit
      ? `"${title}" concluído hoje e registrado na rotina.`
      : `"${title}" entregue e sem pendências abertas.`,
    definitionOfDone: `Todos os passos essenciais de "${title}" finalizados.`,
    deadline: params.todayIso,
    difficult: isUpkeep ? 1 : 2,
    priority: isUpkeep ? 2 : 3,
    kind,
    pillar,
    isHabit,
    frequency: isHabit ? 'daily' : undefined,
    checklist,
    ...pert,
    source: 'fallback',
  };
}

@Injectable()
export class TaskDraftAiService {
  private readonly logger = new Logger(TaskDraftAiService.name);

  constructor(private readonly geminiExecutor: GeminiExecutorService) {}

  async generateDraft(params: TaskDraftPromptParams): Promise<TaskDraftResult> {
    const fallback = buildTaskDraftFallback(params);

    try {
      const parsed = await generateValidated(
        this.geminiExecutor,
        'tasks.draft',
        buildTaskDraftPrompt(params),
        {
          responseMimeType: 'application/json',
          maxOutputTokens: 800,
          temperature: 0.35,
        },
      );

      const kind: 'quest' | 'upkeep' =
        parsed.kind === 'upkeep' ? 'upkeep' : parsed.kind === 'quest' ? 'quest' : fallback.kind;
      const isHabit = typeof parsed.isHabit === 'boolean' ? parsed.isHabit : fallback.isHabit;
      const checklist = sanitizeSteps(parsed.checklist, []);
      const pert = normalizePert(
        parsed.pertOptimisticMinutes,
        parsed.pertMostLikelyMinutes,
        parsed.pertPessimisticMinutes,
        fallback.pertOptimisticMinutes,
        fallback.pertMostLikelyMinutes,
        fallback.pertPessimisticMinutes,
      );

      return {
        description: parsed.description?.trim() || fallback.description,
        successCriteria: parsed.successCriteria?.trim() || fallback.successCriteria,
        definitionOfDone: parsed.definitionOfDone?.trim() || fallback.definitionOfDone,
        deadline: normalizeDeadline(parsed.deadline, params.todayIso),
        difficult: clampInt(parsed.difficult, 1, 4, fallback.difficult),
        priority: clampInt(parsed.priority, 1, 4, fallback.priority),
        kind,
        pillar: kind === 'upkeep' ? (parsed.pillar ?? fallback.pillar ?? 'order') : undefined,
        isHabit,
        frequency: isHabit ? (parsed.frequency ?? fallback.frequency ?? 'daily') : undefined,
        checklist: checklist.length > 0 ? checklist : fallback.checklist,
        ...pert,
        source: 'ai',
      };
    } catch (error) {
      this.logger.warn(
        `Rascunho de tarefa via fallback local: ${(error as Error)?.message ?? String(error)}`,
      );
      return fallback;
    }
  }
}
