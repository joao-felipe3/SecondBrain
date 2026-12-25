// A chave do jogo (Configurações). Com ele desligado, o app fica só com o trabalho: o modo simples (Fase 17B, item 21).
import { computed, onMounted, ref } from 'vue';
import { useSettings } from '~/composables/useSettings';

/**
 * Para o que está sempre na tela, como a navegação: enquanto não se sabe, vale o padrão (ligado), e nada pisca para quem
 * joga.
 */
export function useGameOn() {
  const { effective } = useSettings();
  return computed(() => effective.value.gamificationEnabled !== false);
}

export function useGameSwitch() {
  const { effective, ensureSettings } = useSettings();
  /** Antes de saber, ninguém aparece: quem desligou o jogo não vê o Bardo piscar. */
  const known = ref(false);
  onMounted(async () => {
    await ensureSettings();
    known.value = true;
  });
  return { game: computed(() => known.value && effective.value.gamificationEnabled) };
}
