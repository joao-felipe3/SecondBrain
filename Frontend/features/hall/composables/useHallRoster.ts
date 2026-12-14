// Quem está no Saguão (Fase 10): a guilda caiu e os companheiros só voltam pela aventura.
import { computed, onActivated, onMounted } from 'vue';
import { useAdventure } from '~/features/adventure/composables/useAdventure';
import { useCharacter } from '~/composables/useCharacter';

/** Mestra Agda, o gato Brasa e a folha de missões no balcão estão lá desde o começo. */
const ALWAYS = ['receptionist', 'hearth-cat', 'counter-ledger'];

/**
 * Vinheta que volta e quem precisa ter voltado para ela aparecer. A mesa do mapa tem Nara e Bram pintados juntos: no
 * final em que só o Bram volta ela fica vazia até existir a variante sem a Nara. As demais são de regiões que ainda
 * não existem.
 */
const RETURNS: Record<string, string[]> = { 'planners-table': ['nara', 'bram'] };

export function presentVignettes(companions: string[]): string[] {
  const back = Object.keys(RETURNS).filter((id) => RETURNS[id]!.every((c) => companions.includes(c)));
  return [...ALWAYS, ...back];
}

export function useHallRoster() {
  const { view, load } = useAdventure();
  const { snapshot } = useCharacter();

  const present = computed(() => new Set(presentVignettes(view.value?.ending?.companions ?? [])));

  /** No Modo minimalista não há jogo: o Saguão fica como sempre foi, cheio. */
  function isPresent(id: string): boolean {
    return snapshot.value?.status === 'disabled' || present.value.has(id);
  }

  onMounted(() => void load());
  onActivated(() => void load());

  return { isPresent };
}
