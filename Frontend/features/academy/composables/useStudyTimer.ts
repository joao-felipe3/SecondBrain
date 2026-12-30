import { ref } from 'vue';

/**
 * Cronômetro do modo de estudo. Conta pelo relógio, e não pelos tiques: com a tela bloqueada ou a aba em segundo
 * plano os tiques atrasam. É o tempo que ele rodou que vale XP.
 */
export function useStudyTimer(initialMinutes = 25) {
  const timerMinutes = ref(initialMinutes);
  const secondsLeft = ref(initialMinutes * 60);
  const running = ref(false);
  let handle: ReturnType<typeof setInterval> | null = null;
  let resumedAt = 0;
  let accumulatedMs = 0;
  let startedAt: string | null = null;

  const elapsedMs = () =>
    Math.min(timerMinutes.value * 60_000, accumulatedMs + (running.value ? Date.now() - resumedAt : 0));

  function tick() {
    secondsLeft.value = timerMinutes.value * 60 - Math.floor(elapsedMs() / 1000);
    if (secondsLeft.value <= 0) stop();
  }

  function stop() {
    if (!running.value) return;
    accumulatedMs = elapsedMs();
    running.value = false;
    if (handle) clearInterval(handle);
    handle = null;
    secondsLeft.value = timerMinutes.value * 60 - Math.floor(accumulatedMs / 1000);
  }

  function reset() {
    stop();
    accumulatedMs = 0;
    startedAt = null;
    secondsLeft.value = timerMinutes.value * 60;
  }

  function select(minutes: number) {
    reset();
    timerMinutes.value = minutes;
    secondsLeft.value = minutes * 60;
  }

  function toggle() {
    if (running.value) return stop();
    startedAt ??= new Date().toISOString();
    resumedAt = Date.now();
    running.value = true;
    handle = setInterval(tick, 1000);
  }

  return {
    timerMinutes,
    secondsLeft,
    running,
    select,
    toggle,
    stop,
    reset,
    startedAt: () => startedAt,
    timedSeconds: () => Math.floor(elapsedMs() / 1000),
  };
}
