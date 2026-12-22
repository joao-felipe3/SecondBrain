// Alertas de tarefas em risco, de qualquer sala: ler o plano de hoje é o que pede ao servidor os alertas do dia (um por
// tarefa e por dia, ver `useDayPlan`). Chamado uma vez, no app.
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { useDayPlan } from '~/composables/useDayPlan';
import { todayKey } from '~/composables/utils/quickAddParser';

export function useRiskAlerts() {
  const today = ref(todayKey());
  useDayPlan(today);

  // o app aberto de um dia para o outro: ao voltar para a aba, vale o dia novo
  const onVisible = () => {
    if (!document.hidden) today.value = todayKey();
  };
  onMounted(() => document.addEventListener('visibilitychange', onVisible));
  onBeforeUnmount(() => document.removeEventListener('visibilitychange', onVisible));
}
