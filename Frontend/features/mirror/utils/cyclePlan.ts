// Textos e contas do plano de 4 a 8 semanas (Fase 15B, itens 23 e 28), sem Vue.
import type { CyclePlanInput, CyclePlanView, PlanSide } from '~/composables/useCyclePlan';
import { duration } from '~/features/journal/utils/journal';

export interface PlanProject {
  id: string;
  name: string;
  workType: string | null;
  usual: number | null;
  planned: number | null;
}
export interface PlanOptions {
  projects: PlanProject[];
  habits: Array<{ id: string; name: string }>;
  recordedDays: number;
  basisDays: number;
}

export const PLAN_WEEKS = [4, 6, 8] as const;
/** Limites da meta semanal, em minutos (os mesmos do servidor). */
export const GOAL_LIMITS = { min: 30, max: 2400 } as const;
/** Meta de partida sem nenhum registro. */
const FALLBACK_GOAL = 120;

export const sideName = ({ name }: Pick<PlanSide, 'name'>): string => name ?? 'Projeto apagado';

/** "3 h de 5 h" */
export const progressText = ({ minutes, weekGoal }: PlanSide): string =>
  `${duration(minutes)} de ${duration(weekGoal)}`;

export const progressPercent = ({ minutes, weekGoal }: PlanSide): number =>
  weekGoal > 0 ? Math.min(100, Math.round((minutes / weekGoal) * 100)) : 0;

/** A linha do Gabinete do Dia. */
export const planLine = (plan: CyclePlanView): string =>
  plan.over
    ? `Seu plano de ${plan.weeks} semanas terminou`
    : `Semana ${plan.week} de ${plan.weeks} · ${sideName(plan.main)}: ${progressText(plan.main)}`;

/** Quanto por semana, em média, no plano inteiro. */
export const averageText = ({ total, weeks }: CyclePlanView): string =>
  duration(Math.round(total.minutes / weeks));

const clamp = (minutes: number): number =>
  Math.min(GOAL_LIMITS.max, Math.max(GOAL_LIMITS.min, Math.round(minutes / 30) * 30));

export const startingGoal = (project: PlanProject | undefined): number =>
  clamp(project?.usual ?? project?.planned ?? FALLBACK_GOAL);

/** De onde veio a meta sugerida. */
export function basisText(project: PlanProject, options: PlanOptions): string {
  if (project.usual !== null) {
    const { recordedDays: days, basisDays } = options;
    const guess =
      days < basisDays ? ` É um palpite: só há ${days} ${days === 1 ? 'dia' : 'dias'} de registro.` : '';
    return `Você faz cerca de ${duration(project.usual)} por semana nele.${guess}`;
  }
  if (project.planned !== null) return 'É a meta semanal que o projeto já tem.';
  return 'Ainda não há registro deste projeto. Comece com pouco: dá para mudar depois.';
}

/** O que falta para poder guardar; vazio quando está tudo certo. */
export function planProblem(input: CyclePlanInput): string {
  const { min, max } = GOAL_LIMITS;
  const valid = (goal: number | null) => goal !== null && goal >= min && goal <= max;
  if (!input.mainId) return 'Escolha o projeto principal.';
  if (!valid(input.mainGoal) || (input.supportId && !valid(input.supportGoal))) {
    return 'As metas vão de meia hora a 40 horas por semana.';
  }
  if (input.supportId && input.supportGoal! >= input.mainGoal) {
    return 'A meta do apoio precisa ser menor que a do principal.';
  }
  return '';
}

/** O mesmo plano, para começar de novo. */
export const repeatInput = ({ weeks, main, support, habit }: CyclePlanView): CyclePlanInput => ({
  weeks,
  mainId: main.projectId,
  mainGoal: main.goal,
  supportId: support?.projectId ?? null,
  supportGoal: support?.goal ?? null,
  habitId: habit?.id ?? null,
});
