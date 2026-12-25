// Descansar direto da Taverna, no cavalete ou no cartão do celular. Não fala de prêmio: a Taverna é pausa.
import { computed, nextTick, ref, watch } from 'vue';
import { useRecovery } from '~/composables/useRecovery';
import type { RecoveryQuestId } from '~/composables/utils/recovery';
import { useQuestClock } from '~/features/recovery/composables/useQuestClock';

export const RESTS: Array<{ id: RecoveryQuestId; name: string; time: string }> = [
  { id: 'sigh', name: 'Suspiro', time: '2 min' },
  { id: 'walk', name: 'Caminhada', time: '10 min' },
];

export function useRest() {
  const { quest, isOpen, open, begin, cancel } = useRecovery();
  const { left } = useQuestClock();
  /** O título recebe o foco quando os botões dão lugar ao relógio, e na volta. */
  const heading = ref<HTMLElement | null>(null);
  const walking = computed(() => quest.value?.id === 'walk');
  const title = computed(() => {
    if (!walking.value) return 'Descansar';
    return left.value ? 'Caminhada' : 'Você caminhou';
  });
  const toHeading = () => void nextTick(() => heading.value?.focus());

  let from: HTMLElement | null = null;
  function rest(id: RecoveryQuestId, event: Event) {
    from = event.currentTarget as HTMLElement;
    begin(id);
    if (id === 'walk') toHeading();
  }
  function giveUp() {
    cancel();
    toHeading();
  }
  // a janela do suspiro fechou: o foco volta ao botão
  watch(isOpen, (shown) => {
    if (shown) return;
    void nextTick(() => from?.isConnected && from.focus());
  });

  return { heading, title, walking, left, rest, giveUp, conclude: open };
}
