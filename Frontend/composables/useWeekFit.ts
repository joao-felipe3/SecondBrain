// A semana ainda cabe? (Fase 15B, item 24): as propostas de ajuste, divididas entre a linha do Gabinete e a Evolução.
import { ref } from 'vue';
import { useApi } from '~/composables/api/useApi';
import { cyclePlanVersion, loadCyclePlan } from '~/composables/useCyclePlan';
import { useSettings } from '~/composables/useSettings';
import { dayToDeadline, todayKey } from '~/composables/utils/dayKeys';
import { useTaskStore } from '~/stores/task';

interface Shortage {
  key: string;
  name: string;
  /** Até este dia não cabe: o que há para fazer e o tempo livre, em minutos. */
  until: string;
  work: number;
  free: number;
}
export type MoveProposal = Shortage & { kind: 'move'; taskId: string; from: string; to: string };
export type GoalProposal = Shortage & { kind: 'goal'; from: number; to: number; missing: number };
export type WeekProposal = MoveProposal | GoalProposal;
export interface WeekFit {
  tight: boolean;
  proposals: WeekProposal[];
  undated: number;
  overdue: number;
}
export type WeekAnswer = 'ok' | 'changed' | 'failed';

const query = () => {
  const now = new Date();
  return {
    date: todayKey(),
    capacityMinutes: useSettings().effective.value.dailyCapacityMinutes,
    tzOffsetMinutes: now.getTimezoneOffset(),
    nowMinute: now.getHours() * 60 + now.getMinutes(),
  };
};

/** Só o navegador preenche, com a resposta do servidor. */
const weekFit = ref<WeekFit | null>(null);
/** O último ajuste aceito nesta tela, para desfazer, e o prazo que a tarefa tinha. */
const done = ref<{ proposal: WeekProposal; deadline: unknown } | null>(null);
/** O pedido que trouxe as propostas: a resposta vai com o mesmo, e o servidor refaz a mesma conta. */
let asked: ReturnType<typeof query> | null = null;
let requestId = 0;

const isFit = (data: unknown): data is WeekFit => Array.isArray((data as WeekFit | null)?.proposals);

export function useWeekFit() {
  const tasks = useTaskStore();

  async function load(): Promise<void> {
    const id = ++requestId;
    const params = query();
    const search = new URLSearchParams(
      Object.entries(params).map(([key, value]) => [key, String(value)]),
    );
    const { data, error } = await useApi(`/day-plan/week?${search}`).get();
    if (id !== requestId || error || !isFit(data)) return;
    weekFit.value = data;
    asked = params;
  }

  const setDeadline = (id: string, deadline: unknown) => {
    tasks.tasks = tasks.tasks.map((task) =>
      String(task._id ?? task.id) === id ? ({ ...task, deadline } as typeof task) : task,
    );
  };

  async function answer(
    choice: 'accept' | 'ignore' | 'undo',
    proposal: WeekProposal,
  ): Promise<WeekAnswer> {
    const { key, to } = proposal;
    const { data, error } = await useApi('/day-plan/week').post({
      ...(asked ?? query()),
      choice,
      key,
      to: String(to),
    });
    if (error || !isFit(data)) {
      if ((error as { status?: number } | null)?.status !== 409) return 'failed';
      done.value = null;
      await load();
      return 'changed';
    }
    requestId += 1; // uma leitura pedida antes da resposta já está velha
    weekFit.value = data;
    const before = done.value;
    done.value = null;
    if (choice === 'ignore') return 'ok';
    if (proposal.kind === 'move') {
      const task = tasks.tasks.find((item) => String(item._id ?? item.id) === proposal.taskId);
      if (choice === 'accept') done.value = { proposal, deadline: task?.deadline };
      setDeadline(proposal.taskId, choice === 'accept' ? dayToDeadline(proposal.to) : before?.deadline);
    } else {
      if (choice === 'accept') done.value = { proposal, deadline: null };
      await loadCyclePlan();
      cyclePlanVersion.value += 1;
    }
    return 'ok';
  }

  return { weekFit, done, load, answer };
}

/** Só para os testes. */
export const resetWeekFit = () => {
  weekFit.value = null;
  done.value = null;
};
