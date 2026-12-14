// Quem está no Saguão (Fase 10): a guilda caiu e os companheiros só voltam pela aventura.
import { computed, onActivated, onMounted } from 'vue';
import { useAdventure } from '~/features/adventure/composables/useAdventure';
import { useCharacter } from '~/composables/useCharacter';

/** Mestra Agda, o gato Brasa e a folha de missões no balcão estão lá desde o começo. */
const ALWAYS = ['receptionist', 'hearth-cat', 'counter-ledger'];

/**
 * Vinheta que volta, quem precisa ter voltado e quem não pode. A mesa do mapa tem uma variante só com o Bram, para o
 * final em que a Nara fica. As demais são de regiões que ainda não existem.
 */
const RETURNS: Record<string, { with: string[]; without?: string[] }> = {
  'planners-table': { with: ['nara', 'bram'] },
  'planners-table-bram': { with: ['bram'], without: ['nara'] },
};

export function presentVignettes(companions: string[]): string[] {
  const back = Object.entries(RETURNS)
    .filter(([, rule]) => rule.with.every((c) => companions.includes(c)))
    .filter(([, rule]) => !rule.without?.some((c) => companions.includes(c)))
    .map(([id]) => id);
  return [...ALWAYS, ...back];
}

export function useHallRoster() {
  const { view, load } = useAdventure();
  const { snapshot } = useCharacter();

  const present = computed(() => new Set(presentVignettes(view.value?.ending?.companions ?? [])));

  /** No Modo minimalista não há jogo: o Saguão fica como sempre foi, cheio. */
  function isPresent(id: string): boolean {
    // o jogo desligado mostra a guilda inteira, sem a variante da história
    if (snapshot.value?.status === 'disabled') return id !== 'planners-table-bram';
    return present.value.has(id);
  }

  onMounted(() => void load());
  onActivated(() => void load());

  return { isPresent };
}
