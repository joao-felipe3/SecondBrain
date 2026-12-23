// Os botões de um hábito aberto, sem tela: feito, pular e retomar. Usado pelo cartão do mural e pela linha do celular.
import { ref } from 'vue';
import { notify } from '~/composables/ui/useNotice';
import { useTaskStore } from '~/stores/task';

export function useHabitCard(
  getId: () => string,
  { onComplete, onSkip }: { onComplete: () => void; onSkip: () => void },
) {
  const taskStore = useTaskStore();
  const isLoading = ref(false);

  async function run(action: () => Promise<void>) {
    isLoading.value = true;
    try {
      await action();
    } finally {
      isLoading.value = false;
    }
  }

  const complete = () =>
    run(async () => {
      if ((await taskStore.handleRecurringCompletion(getId())).success) onComplete();
    });
  const skip = () =>
    run(async () => {
      if ((await taskStore.skipRecurringTask(getId())).success) onSkip();
    });
  const resume = () =>
    run(async () => {
      const { success } = await taskStore.changeHabitSeries(getId(), 'resume');
      if (success) notify('Hábito retomado, de hoje em diante.', 'success');
      else notify('Não foi possível retomar o hábito agora. Tente de novo.', 'error');
    });

  return { isLoading, complete, skip, resume };
}
