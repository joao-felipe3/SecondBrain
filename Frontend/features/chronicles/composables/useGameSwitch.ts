// A chave do jogo (Configurações). Com ele desligado, o Salão fica só com o trabalho: sem Bardo, Mestre nem lacres.
import { computed, onMounted, ref } from 'vue';
import { useSettings } from '~/composables/useSettings';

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
