// O custo previsto das missões do dia e a Energia que há para elas (Fase 14, itens 11 e 19). Falha silenciosa: sem o
// servidor, a tela do dia segue sem a linha de Energia.
import { computed, ref, watch, type Ref } from 'vue';
import { useApi } from '~/composables/api/useApi';
import { currentCharacter } from '~/composables/useCharacter';
import { energyFit, periodOf, type DayEffortView } from '~/composables/utils/effort';
import { getUserId } from '~/composables/utils/userId';
import type { Assignments, DayChip, DayWindow } from '~/composables/utils/dayAllocation';

export type NudgeDirection = 'lighter' | 'heavier';

export function useDayEffort(
  date: Ref<string>,
  chips: Ref<DayChip[]>,
  windows: Ref<DayWindow[]>,
  placed: Ref<Assignments>,
) {
  const effort = ref<DayEffortView | null>(null);
  const url = (path: string) => `/effort/${getUserId()}/${path}`;

  let requestId = 0;
  async function loadEffort() {
    const id = ++requestId;
    const tasks = chips.value.map((chip) => ({ id: chip.id, minutes: chip.minutes }));
    const res = await useApi(url('day')).post({ date: date.value, tasks });
    if (id !== requestId) return;
    effort.value = !res?.error && res?.data?.tasks ? (res.data as DayEffortView) : null;
  }

  const fit = computed(() => energyFit(effort.value, placed.value, chips.value, windows.value));

  /** Hora em que a missão está prevista: a da janela dela ou, na bandeja, agora. */
  function minuteOf(chipId: string): number {
    const window = windows.value[placed.value[chipId] ?? -1];
    const now = new Date();
    return window ? window.start % 1440 : now.getHours() * 60 + now.getMinutes();
  }

  function forecastOf(chipId: string): { rpe: number; cost: number } | null {
    const task = effort.value?.tasks[chipId];
    if (!task) return null;
    const period = periodOf(minuteOf(chipId));
    return { rpe: task.rpe[period]!, cost: task.cost[period]! };
  }

  /** "Mais leve" ou "mais pesada": conta como uma resposta e refaz a previsão de todas. */
  async function nudge(chipId: string, direction: NudgeDirection): Promise<boolean> {
    const chip = chips.value.find((c) => c.id === chipId);
    if (!chip) return false;
    const { error } = await useApi(url('nudge')).post({
      taskId: chipId,
      direction,
      minutes: chip.minutes,
      atMinute: minuteOf(chipId),
    });
    if (error) return false;
    await loadEffort();
    return true;
  }

  // outra data, outras missões ou outra Energia: pede de novo
  watch(
    () => [
      date.value,
      chips.value.map((chip) => `${chip.id}:${chip.minutes}`).join(),
      currentCharacter.value?.energy,
      currentCharacter.value?.status,
    ],
    () => void loadEffort(),
  );

  return { effort, fit, forecastOf, nudge, loadEffort };
}
