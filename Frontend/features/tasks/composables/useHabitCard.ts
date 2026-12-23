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
      const { success, error } = await taskStore.handleRecurringCompletion(getId());
      if (success) onComplete();
      else notify(String(error || 'Não foi possível concluir o hábito agora.'), 'error');
    });
  const skip = () =>
    run(async () => {
      const { success } = await taskStore.skipRecurringTask(getId());
      if (success) onSkip();
      else notify('Não foi possível pular o hábito agora. Tente de novo.', 'error');
    });
  const resume = () =>
    run(async () => {
      const { success } = await taskStore.changeHabitSeries(getId(), 'resume');
      if (success) notify('Hábito retomado, de hoje em diante.', 'success');
      else notify('Não foi possível retomar o hábito agora. Tente de novo.', 'error');
    });

  return { isLoading, complete, skip, resume };
}
