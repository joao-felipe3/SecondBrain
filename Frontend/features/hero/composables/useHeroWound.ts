// O ferimento que o retrato do herói mostra agora (Fase 14, requisito 6): sai da Vida do snapshot.
import { computed } from 'vue';
import { currentCharacter } from '~/composables/useCharacter';
import { useSettings } from '~/composables/useSettings';
import { woundOf } from '~/composables/utils/character';

export function useHeroWound() {
  const { settings } = useSettings();
  return computed(() => woundOf(currentCharacter.value, !!settings.value?.gentleMode));
}
