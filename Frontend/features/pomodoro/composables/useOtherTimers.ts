// O cronômetro que corre em outro aparelho (Fase 17, item 21). Só mostra: o relógio continua sendo de quem o ligou.
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { readDevice } from '~/composables/live/runningSession';
import { onLiveView } from '~/composables/live/useLiveUpdates';
import { useApiFetch } from '~/composables/useApiFetch';

interface OtherClock {
  kind: string;
  secondsLeft: number;
  onPhone: boolean;
}

/** Os minutos na tela não precisam de mais que isto. */
const TICK_MS = 10_000;

export function useOtherTimers() {
  const { get } = useApiFetch();
  const clocks = ref<Array<OtherClock & { endsAt: number }>>([]);
  const now = ref(Date.now());

  async function load() {
    try {
      const device = encodeURIComponent(readDevice().key);
      const rows = await get<OtherClock[]>(`/running-sessions/${device}/others`);
      now.value = Date.now();
      clocks.value = (Array.isArray(rows) ? rows : []).map((row) => ({
        ...row,
        endsAt: now.value + row.secondsLeft * 1000,
      }));
    } catch {
      // sem servidor: o que já está na tela segue até acabar o tempo
    }
  }

  const line = computed(() => {
    const clock = clocks.value.find((other) => other.endsAt > now.value);
    if (!clock) return '';
    const what = clock.kind.endsWith('break') ? 'Pausa' : 'Foco';
    const where = clock.onPhone ? 'celular' : 'computador';
    const minutes = Math.ceil((clock.endsAt - now.value) / 60_000);
    return `${what} no ${where} · ${minutes === 1 ? 'falta 1 min' : `faltam ${minutes} min`}`;
  });

  function onVisible() {
    if (document.visibilityState === 'visible') void load();
  }

  let timer: ReturnType<typeof setInterval> | undefined;
  let stopLive: (() => void) | undefined;
  onMounted(() => {
    void load();
    stopLive = onLiveView('pomodoro', () => void load());
    document.addEventListener('visibilitychange', onVisible);
    timer = setInterval(() => (now.value = Date.now()), TICK_MS);
  });
  onBeforeUnmount(() => {
    stopLive?.();
    document.removeEventListener('visibilitychange', onVisible);
    clearInterval(timer);
  });

  return { line, load };
}
