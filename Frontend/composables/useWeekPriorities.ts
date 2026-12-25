// Prioridades da semana (Fase 17B, item 11): até três, escolhidas na Revisão da semana e à vista no plano de cada dia.
// Só mostram: não mudam a ordem do plano, não valem XP e somem sozinhas quando a semana passa.
import { computed, ref, shallowRef } from 'vue';
import { apiErrorMessage, apiRequest } from '~/composables/api/http';
import { onLiveView } from '~/composables/live/useLiveUpdates';
import { notify } from '~/composables/ui/useNotice';
import { addDays, todayKey, type DayKey } from '~/composables/utils/dayKeys';
import { useTaskStore } from '~/stores/task';

export const MAX_PRIORITIES = 3;
/** Quem revisa todo domingo ainda vê a lista antiga no domingo seguinte, até escolher a nova. */
const VALID_DAYS = 7;

export interface WeekPriority {
  id: string;
  name: string;
  taskId: string | null;
  done: boolean;
}
interface WeekPrioritiesView {
  chosenOn: DayKey | null;
  items: WeekPriority[];
}
export type PriorityChoice = Pick<WeekPriority, 'name' | 'taskId'>;

const view = shallowRef<WeekPrioritiesView>({ chosenOn: null, items: [] });
const saving = ref(false);
let loaded: Promise<void> | null = null;

/** Volta ao estado de antes de carregar (usado nos testes). */
export function resetWeekPriorities() {
  view.value = { chosenOn: null, items: [] };
  saving.value = false;
  loaded = null;
}

const isView = (data: unknown): data is WeekPrioritiesView =>
  Array.isArray((data as WeekPrioritiesView | null)?.items);

async function load(): Promise<void> {
  const data = await apiRequest<unknown>('/week-priorities').catch(() => null);
  if (isView(data)) view.value = data;
  // sem resposta, a próxima tela tenta de novo
  else loaded = null;
}

async function save(path: string, body: object, failure: string): Promise<boolean> {
  saving.value = true;
  try {
    const data = await apiRequest<unknown>(path, { method: 'PUT', body });
    if (isView(data)) view.value = data;
    return true;
  } catch (error) {
    notify(apiErrorMessage(error, failure), 'error');
    return false;
  } finally {
    saving.value = false;
  }
}

export function useWeekPriorities() {
  const taskStore = useTaskStore();

  const ensure = () => (loaded ??= load());

  /** A tarefa concluída aqui já aparece feita, sem esperar o servidor. */
  const items = computed<WeekPriority[]>(() =>
    view.value.items.map((item) => {
      const task = item.taskId
        ? (taskStore.tasks as any[]).find(({ _id }) => String(_id) === item.taskId)
        : null;
      return task ? { ...item, name: task.name, done: task.isConcluded === true } : item;
    }),
  );
  const isCurrent = computed(
    () => view.value.chosenOn !== null && todayKey() <= addDays(view.value.chosenOn, VALID_DAYS),
  );

  const choose = (choices: readonly PriorityChoice[]) =>
    save(
      '/week-priorities',
      {
        today: todayKey(),
        items: choices.map(({ name, taskId }) => ({ name, ...(taskId ? { taskId } : {}) })),
      },
      'Não foi possível guardar as prioridades agora.',
    );
  const setDone = (id: string, done: boolean) =>
    save(`/week-priorities/${id}/done`, { done }, 'Não foi possível marcar agora.');

  return {
    items,
    /** As que valem hoje. */
    current: computed(() => (isCurrent.value ? items.value : [])),
    chosenOn: computed(() => view.value.chosenOn),
    saving,
    ensure,
    choose,
    setDone,
  };
}

/** Outra aba ou aparelho mudou a lista. */
onLiveView('week-priorities', () => {
  if (loaded) void load();
});
