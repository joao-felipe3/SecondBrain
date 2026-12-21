import { computed, type ComputedRef, type Ref } from 'vue';
import { currentCharacter } from '~/composables/useCharacter';
import type { CharacterClassId } from '~/composables/utils/character';
import type { FamiliarId } from '~/features/hero/composables/storyPeople';
import { usePlayerStore } from '~/stores/player';

/** o visual do herói novo em cada classe (`scripts/action-sprites/actors/*-pl.json`) */
export const CLASS_HEROES: Record<CharacterClassId, string> = {
  adventurer: 'aprendiz-pl',
  mage: 'mago-pl',
  rogue: 'ladino-pl',
  guardian: 'guardiao-pl',
};

/** a roupa do Aventureiro por nível, do maior para o menor; as outras classes têm um visual só (AV12) */
export const ADVENTURER_TIERS: { minLevel: number; hero: string }[] = [
  { minLevel: 35, hero: 'lendario-pl' },
  { minLevel: 20, hero: 'veterano-pl' },
  { minLevel: 10, hero: 'aventureiro-pl' },
  { minLevel: 5, hero: 'escudeiro-pl' },
  { minLevel: 1, hero: 'aprendiz-pl' },
];

/** o item de familiar do inventário e o desenho dele na arte nova */
const EQUIPPED_FAMILIARS: Record<string, FamiliarId> = { 'gato-preto': 'gato' };

export function heroManifestOf(id?: CharacterClassId, level = 1): string {
  const look = id ? CLASS_HEROES[id] : undefined;
  const hero =
    look && id !== 'adventurer'
      ? look
      : (ADVENTURER_TIERS.find((tier) => level >= tier.minLevel)?.hero ?? CLASS_HEROES.adventurer);
  return `/sprites/hero/${hero}/manifest.json`;
}

/** o herói da classe atual do personagem e, no Aventureiro, a roupa do nível */
export function useClassHero() {
  return computed(() =>
    heroManifestOf(currentCharacter.value?.class?.id, currentCharacter.value?.level),
  );
}

/** o familiar equipado vale no lugar do da história */
export function useHeroFamiliar(
  story: Ref<FamiliarId | undefined> | ComputedRef<FamiliarId | undefined>,
) {
  const player = usePlayerStore();
  return computed(() => EQUIPPED_FAMILIARS[player.equipped.familiar ?? ''] ?? story.value);
}
