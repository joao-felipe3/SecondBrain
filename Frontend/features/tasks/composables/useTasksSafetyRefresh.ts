import { onBeforeUnmount, onMounted } from 'vue';
import { isLiveConnected } from '~/composables/live/useLiveUpdates';
import { useTaskStore } from '~/stores/task';

/** De quanto em quanto tempo se confere a idade da lista. Sem os avisos ao vivo, é também o ritmo da busca. */
export const SAFETY_CHECK_MS = 30_000;
/** Com os avisos chegando, a lista inteira só é buscada de novo depois disto. */
export const SAFETY_REFRESH_MS = 5 * 60_000;

/**
 * Rede de segurança do mural: a lista de tarefas pesa perto de 1 MB e as mudanças já chegam pelos avisos ao vivo. Com a
 * aba escondida nada é buscado.
 */
export function useTasksSafetyRefresh() {
  let timer: ReturnType<typeof setInterval> | undefined;

  const check = () => {
    if (document.hidden) return;
    const store = useTaskStore();
    const age = Date.now() - store.lastLoadedAt;
    if (!isLiveConnected() || age >= SAFETY_REFRESH_MS) void store.loadTasks();
  };

  onMounted(() => {
    timer = setInterval(check, SAFETY_CHECK_MS);
    document.addEventListener('visibilitychange', check);
  });
  onBeforeUnmount(() => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', check);
  });
}
