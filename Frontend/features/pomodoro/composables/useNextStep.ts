// O "próximo passo ao retomar" que a pessoa anotou ao fim do último Bloco Maker: volta quando ela retoma a tarefa.
import { ref, watch, type Ref } from 'vue';
import { useApiFetch } from '~/composables/useApiFetch';
import { getUserId } from '~/composables/utils/userId';

interface NextStep {
  text: string;
  at: string;
}

export function useNextStep(taskId: Ref<string>) {
  const { get } = useApiFetch();
  const nextStep = ref<NextStep | null>(null);

  watch(
    taskId,
    async (id) => {
      nextStep.value = null;
      if (!id) return;
      try {
        const path = `/pomodoro/${encodeURIComponent(getUserId())}/tasks/${encodeURIComponent(id)}/next-step`;
        const saved = (await get<{ nextStep: NextStep | null }>(path))?.nextStep;
        if (taskId.value === id && saved?.text) nextStep.value = saved;
      } catch {
        // sem servidor, a sessão começa sem o lembrete
      }
    },
    { immediate: true },
  );

  return nextStep;
}
