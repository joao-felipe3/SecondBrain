// O relógio da quest de descanso em curso: quanto passou e quanto falta, em segundos.
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { useRecovery } from '~/composables/useRecovery';
import { QUEST_SECONDS } from '~/composables/utils/recovery';

export function useQuestClock() {
  const { quest } = useRecovery();
  const now = ref(Date.now());
  const elapsed = computed(() =>
    quest.value ? Math.max(0, (now.value - quest.value.startedAt) / 1000) : 0,
  );
  const left = computed(() =>
    quest.value ? Math.max(0, Math.ceil(QUEST_SECONDS[quest.value.id] - elapsed.value)) : 0,
  );

  let timer: ReturnType<typeof setInterval> | undefined;
  watch(
    quest,
    (active) => {
      clearInterval(timer);
      now.value = Date.now();
      if (active) timer = setInterval(() => (now.value = Date.now()), 250);
    },
    { immediate: true },
  );
  onBeforeUnmount(() => clearInterval(timer));

  return { elapsed, left };
}
