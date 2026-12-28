// Textos e contas do plano de 4 a 8 semanas e periodização (Fase 15B, itens 22, 23 e 28), sem Vue.
import type {
  CyclePlanInput,
  CyclePlanView,
  CycleWeeks,
  MakerSuggestedMinutes,
  PlanSide,
  WeekIntensity,
} from '~/composables/useCyclePlan';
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
export const MAX_RECOVERY_WEEKDAYS = 3;
/** Limites da meta semanal, em minutos (os mesmos do servidor). */
export const GOAL_LIMITS = { min: 30, max: 2400 } as const;
/** Meta de partida sem nenhum registro. */
const FALLBACK_GOAL = 120;

export const WAVE_PRESETS: Record<CycleWeeks, readonly WeekIntensity[]> = {
  4: ['medium', 'medium', 'heavy', 'light'],
  6: ['medium', 'heavy', 'medium', 'heavy', 'medium', 'light'],
  8: ['medium', 'medium', 'heavy', 'light', 'medium', 'heavy', 'heavy', 'light'],
};

export const INTENSITY_LABEL: Record<WeekIntensity, string> = {
  light: 'Semana leve (deload)',
  medium: 'Semana média',
  heavy: 'Semana pesada',
};

export const INTENSITY_SHORT: Record<WeekIntensity, string> = {
  light: 'Leve',
  medium: 'Média',
  heavy: 'Pesada',
};

export const WEEKDAYS: ReadonlyArray<{ value: number; short: string; name: string }> = [
  { value: 0, short: 'Dom', name: 'domingo' },
  { value: 1, short: 'Seg', name: 'segunda' },
  { value: 2, short: 'Ter', name: 'terça' },
  { value: 3, short: 'Qua', name: 'quarta' },
  { value: 4, short: 'Qui', name: 'quinta' },
  { value: 5, short: 'Sex', name: 'sexta' },
  { value: 6, short: 'Sáb', name: 'sábado' },
];

export const uniformWeekKinds = (weeks: CycleWeeks): WeekIntensity[] =>
  Array.from({ length: weeks }, () => 'medium');

export const waveWeekKinds = (weeks: CycleWeeks): WeekIntensity[] => [...WAVE_PRESETS[weeks]];

export function normalizeWeekKinds(
  weeks: CycleWeeks,
  raw?: readonly WeekIntensity[] | null,
): WeekIntensity[] {
  return Array.from({ length: weeks }, (_, i) => raw?.[i] ?? 'medium');
}

export function nextIntensity(current: WeekIntensity): WeekIntensity {
  if (current === 'medium') return 'heavy';
  if (current === 'heavy') return 'light';
  return 'medium';
}

export const isUniformKinds = (kinds?: readonly WeekIntensity[] | null): boolean =>
  !kinds?.length || kinds.every((k) => k === 'medium');

export const sideName = ({ name }: Pick<PlanSide, 'name'>): string => name ?? 'Projeto apagado';

/** "3 h de 5 h" */
export const progressText = ({ minutes, weekGoal }: PlanSide): string =>
  `${duration(minutes)} de ${duration(weekGoal)}`;

export const progressPercent = ({ minutes, weekGoal }: PlanSide): number =>
  weekGoal > 0 ? Math.min(100, Math.round((minutes / weekGoal) * 100)) : 0;

/** A linha do Gabinete do Dia. */
export function planLine(plan: CyclePlanView): string {
  if (plan.over) return `Seu plano de ${plan.weeks} semanas terminou`;
  const base = `Semana ${plan.week} de ${plan.weeks} · ${sideName(plan.main)}: ${progressText(plan.main)}`;
  if (plan.recoveryToday) return `${base} · Dia de recuperação`;
  if (plan.currentIntensity && plan.currentIntensity !== 'medium') {
    return `${base} · ${INTENSITY_SHORT[plan.currentIntensity]}`;
  }
  return base;
}

/** Explica por que a meta desta semana está diferente da meta base. */
export function weekGoalNote(plan: CyclePlanView): string {
  const { goal, weekGoal, eased } = plan.main;
  if (weekGoal === goal) return '';
  if (eased) return 'A meta está menor só nesta semana, por um ajuste que você aceitou.';
  if (weekGoal > goal) return 'Semana pesada: meta 20% acima do ritmo base.';
  if (plan.currentIntensity === 'light') {
    return 'Semana leve (deload): meta e capacidade em 70% para consolidar o ritmo.';
  }
  return 'A meta está menor por causa da semana leve.';
}

/** Texto curto para a sugestão de Bloco Maker conforme o ritmo do ciclo. */
export function makerRhythmNote(
  intensity: WeekIntensity | undefined,
  recoveryToday: boolean | undefined,
  minutes: MakerSuggestedMinutes | undefined,
): string {
  if (recoveryToday) {
    return 'Hoje é seu dia de recuperação deliberada. Prefira descanso ou um bloco curto de 60 min.';
  }
  if (intensity === 'heavy') {
    return `Semana pesada: Blocos Maker de ${minutes ?? 120} min sugeridos para aprofundar o foco.`;
  }
  if (intensity === 'light') {
    return `Semana leve (deload): Blocos Maker mais curtos (${minutes ?? 60} min) para manter o ritmo sem desgaste.`;
  }
  return '';
}

export function recoveryWeekdaysText(days?: readonly number[] | null): string {
  if (!days?.length) return '';
  const labels = days
    .map((d) => WEEKDAYS.find((item) => item.value === d)?.short)
    .filter((label): label is string => !!label);
  return labels.join(', ');
}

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
  if ((input.recoveryWeekdays?.length ?? 0) > MAX_RECOVERY_WEEKDAYS) {
    return `Escolha no máximo ${MAX_RECOVERY_WEEKDAYS} dias fixos de recuperação por semana.`;
  }
  return '';
}

/** O mesmo plano, para começar de novo. */
export const repeatInput = ({
  weeks,
  main,
  support,
  habit,
  weekKinds,
  recoveryWeekdays,
}: CyclePlanView): CyclePlanInput => ({
  weeks,
  mainId: main.projectId,
  mainGoal: main.goal,
  supportId: support?.projectId ?? null,
  supportGoal: support?.goal ?? null,
  habitId: habit?.id ?? null,
  ...(!isUniformKinds(weekKinds) ? { weekKinds: normalizeWeekKinds(weeks, weekKinds) } : {}),
  ...(recoveryWeekdays?.length ? { recoveryWeekdays: [...recoveryWeekdays] } : {}),
});
