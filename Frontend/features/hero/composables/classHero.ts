import { computed } from 'vue';
import { currentCharacter } from '~/composables/useCharacter';
import type { CharacterClassId } from '~/composables/utils/character';

/** o visual do herói novo em cada classe (`scripts/action-sprites/actors/*-pl.json`) */
export const CLASS_HEROES: Record<CharacterClassId, string> = {
  adventurer: 'aprendiz-pl',
  mage: 'mago-pl',
  rogue: 'ladino-pl',
  guardian: 'guardiao-pl',
};

export function heroManifestOf(id?: CharacterClassId): string {
  return `/sprites/hero/${CLASS_HEROES[id ?? 'adventurer'] ?? CLASS_HEROES.adventurer}/manifest.json`;
}

/** o herói da classe atual do personagem; sem personagem carregado, o Aventureiro */
export function useClassHero() {
  return computed(() => heroManifestOf(currentCharacter.value?.class?.id));
}
