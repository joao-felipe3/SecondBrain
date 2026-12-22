// Avisa o Guardião do computador que uma sessão do cronômetro está rodando, para o bloqueio suave (Fase 13, item 9).
import { watch } from 'vue';
import { useApiFetch } from '~/composables/useApiFetch';
import { useMonitoring } from '~/composables/useMonitoring';
import { usePomodoro } from '~/composables/usePomodoro';
import { getUserId } from '~/composables/utils/userId';
import { useTaskStore } from '~/stores/task';

export function useGuardianFocus() {
  const { post } = useApiFetch();
  const { state } = usePomodoro();
  const { isEnabled } = useMonitoring();
  const taskStore = useTaskStore();

  /** Só apaga o aviso quem o mandou: uma segunda aba parada não derruba a sessão da primeira. */
  let announced = false;

  const send = (body: Record<string, unknown>) =>
    // sem servidor, o foco segue igual: o bloqueio suave é um extra
    post(`/monitoring/${encodeURIComponent(getUserId())}/guardian/focus`, body).catch(() => undefined);

  watch(
    () => {
      const { status, kind, endsAt, taskId } = state.value;
      if (!isEnabled.value || status !== 'running' || !endsAt || endsAt <= Date.now()) return null;
      const phase = kind === 'short-break' || kind === 'long-break' ? 'break' : 'focus';
      const task = (taskStore.tasks as Array<{ _id?: string; name?: string }>).find(
        (t) => t._id === taskId,
      );
      return JSON.stringify({
        phase,
        endsAt: new Date(endsAt).toISOString(),
        ...(task?.name ? { taskName: task.name.slice(0, 200) } : {}),
      });
    },
    (session) => {
      if (session) {
        announced = true;
        void send(JSON.parse(session) as Record<string, unknown>);
      } else if (announced) {
        announced = false;
        void send({});
      }
    },
    { immediate: true },
  );
}
