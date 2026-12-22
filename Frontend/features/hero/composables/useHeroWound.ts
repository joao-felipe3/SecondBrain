// O que o retrato do herói mostra dos vitais (Fase 14, requisito 6): ferimento pela Vida e cansaço pela Energia.
import { computed } from 'vue';
import { currentCharacter } from '~/composables/useCharacter';
import { useSettings } from '~/composables/useSettings';
import { isTired, woundOf } from '~/composables/utils/character';

export function useHeroWound() {
  const { settings } = useSettings();
  return computed(() => woundOf(currentCharacter.value, !!settings.value?.gentleMode));
}

export const useHeroTired = () => computed(() => isTired(currentCharacter.value));
