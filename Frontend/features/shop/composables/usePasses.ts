// Os passes guardados e o passe grátis do dia (extensão da Fase 6), para a linha do quadro e a lista completa.
import { computed } from 'vue';
import { useLockClock } from '~/composables/useLockClock';
import { useRewards } from '~/composables/useRewards';
import { useSourceLock } from '~/composables/useSourceLock';
import { guardianGap } from '~/composables/utils/lockSources';

export function usePasses() {
  const { lock, busy, error, start, startFree } = useSourceLock();
  const { now } = useLockClock();
  const { activeRewards } = useRewards();

  const running = computed(
    () => lock.value?.passes.find((pass) => pass.runningUntil && pass.runningUntil > now.value) ?? null,
  );
  /** Quanto falta do passe que está correndo, em ms. */
  const runningLeft = computed(() => (running.value?.runningUntil ?? 0) - now.value);
  const stored = computed(() => lock.value?.passes.filter((pass) => pass.runningUntil === null) ?? []);
  const isShown = computed(() => Boolean(lock.value?.current || lock.value?.passes.length));
  const unlocks = computed(() => activeRewards.value.filter((reward) => reward.sources?.length));
  const hasFree = computed(() =>
    Boolean(lock.value?.current && lock.value.freeAvailable && !running.value),
  );

  /** Por que nenhum passe pode começar agora. */
  const blocker = computed(() => {
    if (running.value) return 'Já há um passe correndo.';
    if (lock.value?.heldBy === 'focus') return 'Guardado até a sessão de foco acabar.';
    if (lock.value?.heldBy === 'contract') return 'Guardado até o contrato de foco acabar.';
    if (!lock.value?.current) return 'As fontes estão abertas agora: o passe fica guardado.';
    return null;
  });
  const offline = computed(() => (lock.value?.current ? guardianGap(lock.value.guardian) : null));

  return {
    lock,
    busy,
    error,
    start,
    startFree,
    running,
    runningLeft,
    stored,
    isShown,
    unlocks,
    hasFree,
    blocker,
    offline,
  };
}
