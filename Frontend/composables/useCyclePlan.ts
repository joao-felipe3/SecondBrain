// Plano de 4 a 8 semanas (Fase 15B, itens 22, 23 e 28): o plano em curso, dividido entre o Gabinete, a Evolução e a revisão.
import { ref } from 'vue';
import { useApi, type ApiResult } from '~/composables/api/useApi';

export type CycleWeeks = 4 | 6 | 8;
export type WeekIntensity = 'light' | 'medium' | 'heavy';
export type MakerSuggestedMinutes = 60 | 90 | 120;

/** Tempos em minutos. */
export interface PlanSide {
  projectId: string;
  /** `null`: o projeto foi apagado. */
  name: string | null;
  workType: string | null;
  goal: number;
  /** A meta desta semana: a intensidade da semana, a semana leve e o ajuste aceito a alteram. */
  weekGoal: number;
  /** Menor porque a pessoa aceitou um ajuste da semana. */
  eased?: boolean;
  minutes: number;
}
export interface CycleNumbers {
  activeDays: number;
  minutes: number;
  tasks: number;
  quality: { average: number; count: number } | null;
}
export interface CyclePlanView {
  from: string;
  to: string;
  weeks: CycleWeeks;
  week: number;
  over: boolean;
  weekKinds?: WeekIntensity[];
  currentIntensity?: WeekIntensity;
  makerMinutes?: MakerSuggestedMinutes;
  makerBlocks?: number;
  recoveryWeekdays?: number[];
  recoveryToday?: boolean;
  main: PlanSide;
  support: PlanSide | null;
  habit: { id: string; name: string | null; done: number } | null;
  others: number;
  current: CycleNumbers & { from: string; to: string };
  total: CycleNumbers;
  history: Array<{ from: string; to: string; minutes: number; intensity?: WeekIntensity }>;
}
export interface CyclePlanInput {
  weeks: CycleWeeks;
  mainId: string;
  mainGoal: number;
  supportId: string | null;
  supportGoal: number | null;
  habitId: string | null;
  weekKinds?: WeekIntensity[];
  recoveryWeekdays?: number[];
}

/** Só o navegador preenche, com a resposta do servidor. */
export const cyclePlan = ref<CyclePlanView | null>(null);
/** Muda quando o plano é guardado, parado ou muda o dia de recuperação: o Plano do dia pede a ordem de novo. */
export const cyclePlanVersion = ref(0);

/** Guarda o plano da resposta e diz se deu certo. */
async function take(request: Promise<ApiResult>): Promise<boolean> {
  const { data, error } = await request;
  const plan = (data as { plan?: CyclePlanView | null } | null)?.plan;
  if (error || plan === undefined) return false;
  cyclePlan.value = plan;
  return true;
}

export const loadCyclePlan = (): Promise<boolean> => take(useApi('/mirror/plan').get());

async function change(request: Promise<ApiResult>): Promise<boolean> {
  const ok = await take(request);
  if (ok) cyclePlanVersion.value += 1;
  return ok;
}
export const saveCyclePlan = (input: CyclePlanInput): Promise<boolean> =>
  change(useApi('/mirror/plan').post(input));
export const stopCyclePlan = (): Promise<boolean> => change(useApi('/mirror/plan').remove());
export const setCycleRecoveryDay = (active: boolean, day?: string): Promise<boolean> =>
  change(useApi('/mirror/plan/recovery-day').post(day ? { active, day } : { active }));
