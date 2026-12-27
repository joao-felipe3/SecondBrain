// O relógio de quem mostra um prazo que mora no servidor: conta os segundos e relê quando algo vence ou muda em outro
// lugar. Cada assunto tem um só, que anda enquanto alguém o mostra: duas telas do mesmo assunto não contam em dobro.
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { onLiveView } from './useLiveUpdates';

/** `isStale`: algo venceu desde a última leitura? */
export function sharedClock(load: () => Promise<void>, isStale: (now: number) => boolean) {
  const now = ref(Date.now());
  let users = 0;
  let timer: ReturnType<typeof setInterval> | undefined;
  let stopLive: (() => void) | undefined;

  function start() {
    let staleFor = 0;
    timer = setInterval(() => {
      now.value = Date.now();
      // na hora, e depois a cada 5 s: o relógio daqui pode estar adiantado
      staleFor = isStale(now.value) ? staleFor + 1 : 0;
      if (staleFor % 5 === 1) void load();
    }, 1000);
    // a mudança também pode vir do Guardião do computador
    stopLive = onLiveView('monitoring', () => void load());
  }

  return function useSharedClock() {
    onMounted(() => {
      // quem chega lê de novo: o que mostra não pode vir de uma leitura antiga
      now.value = Date.now();
      void load();
      users += 1;
      if (users === 1) start();
    });
    onBeforeUnmount(() => {
      users -= 1;
      if (users) return;
      clearInterval(timer);
      stopLive?.();
    });
    return { now };
  };
}
