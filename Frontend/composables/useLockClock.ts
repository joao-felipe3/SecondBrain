// O relógio de quem mostra a trava: conta os segundos do passe e relê o servidor quando algo vence.
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { onLiveView } from './live/useLiveUpdates';
import { useSourceLock } from './useSourceLock';

export function useLockClock() {
  const { lock, load } = useSourceLock();
  const now = ref(Date.now());

  /** O passe acabou ou a trava do dia terminou desde a última leitura? */
  const isStale = computed(() => {
    const ends = [
      lock.value?.current?.endsAt,
      ...(lock.value?.passes ?? []).map((pass) => pass.runningUntil),
    ];
    return ends.some((end) => typeof end === 'number' && end <= now.value);
  });

  let staleFor = 0;
  let timer: ReturnType<typeof setInterval> | undefined;
  let stopLive: (() => void) | undefined;
  onMounted(() => {
    void load();
    timer = setInterval(() => {
      now.value = Date.now();
      // na hora, e depois a cada 5 s: o relógio daqui pode estar adiantado
      staleFor = isStale.value ? staleFor + 1 : 0;
      if (staleFor % 5 === 1) void load();
    }, 1000);
    // o passe também pode começar na tela do Guardião
    stopLive = onLiveView('monitoring', () => void load());
  });
  onBeforeUnmount(() => {
    clearInterval(timer);
    stopLive?.();
  });

  return { now };
}
