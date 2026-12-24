// Plano de 4 a 8 semanas (Fase 15B, itens 23 e 28): o plano em curso, dividido entre o Gabinete, a gaveta e a revisão.
import { ref } from 'vue';
import { useApi, type ApiResult } from '~/composables/api/useApi';

export type CycleWeeks = 4 | 6 | 8;

/** Tempos em minutos. */
export interface PlanSide {
  projectId: string;
  /** `null`: o projeto foi apagado. */
  name: string | null;
  workType: string | null;
  goal: number;
  /** A meta desta semana: a semana leve e o ajuste aceito a diminuem. */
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
  main: PlanSide;
  support: PlanSide | null;
  habit: { id: string; name: string | null; done: number } | null;
  others: number;
  current: CycleNumbers & { from: string; to: string };
  total: CycleNumbers;
  history: Array<{ from: string; to: string; minutes: number }>;
}
export interface CyclePlanInput {
  weeks: CycleWeeks;
  mainId: string;
  mainGoal: number;
  supportId: string | null;
  supportGoal: number | null;
  habitId: string | null;
}

/** Só o navegador preenche, com a resposta do servidor. */
export const cyclePlan = ref<CyclePlanView | null>(null);
/** Muda quando o plano é guardado ou parado: o Plano do dia pede a ordem de novo. */
export const cyclePlanVersion = ref(0);
/** Outra tela pediu para abrir o plano no Gabinete do Dia. */
export const cyclePlanRequested = ref(false);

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
