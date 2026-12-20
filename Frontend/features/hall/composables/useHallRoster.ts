// Quem está no Saguão (Fase 10): a guilda caiu e os companheiros só voltam pela aventura.
import { computed, onActivated, onMounted } from 'vue';
import { useAdventure, type AdventureView } from '~/features/adventure/composables/useAdventure';
import { useCharacter } from '~/composables/useCharacter';

/** Mestra Agda, o gato Brasa e a folha de missões no balcão estão lá desde o começo. */
const ALWAYS = ['receptionist', 'hearth-cat', 'counter-ledger'];

/**
 * Vinheta que volta, quem precisa ter voltado e quem não pode. A mesa do mapa tem uma variante só com o Bram, para o
 * final em que a Nara fica. O mezanino e a mesa da
 * lareira voltam com o fim da campanha.
 */
const RETURNS: Record<string, { with: string[]; without?: string[] }> = {
  'planners-table': { with: ['nara', 'bram'] },
  'planners-table-bram': { with: ['bram'], without: ['nara'] },
  'dwarf-crate': { with: ['gloin'] },
  'board-readers': { with: ['korga', 'pip'] },
  'library-reader': { with: ['arquivista'] },
  'stair-bard': { with: ['ivo'] },
  'mezzanine-crowd': { with: ['todos'] },
  'drinkers-hearth': { with: ['todos'] },
};

const ORDER = ['forest', 'mines', 'swamp', 'ruins', 'salao'] as const;
/** quem cada região terminada devolve à guilda; a Nara depende do que você fez, e vem das marcas */
const BROUGHT: Record<(typeof ORDER)[number], string[]> = {
  forest: ['bram'],
  mines: ['gloin'],
  swamp: ['korga', 'pip'],
  ruins: ['arquivista', 'ivo'],
  // não é alguém: marca que a guilda está inteira
  salao: ['todos'],
};

/** O final guardado é só o da região atual: quem voltou antes sai das regiões já deixadas para trás. */
export function companionsBack(view: AdventureView | null | undefined): string[] {
  if (!view) return [];
  const at = ORDER.indexOf(view.region ?? 'forest');
  const finished = ORDER.slice(0, view.ending ? at + 1 : at);
  const back = new Set([...finished.flatMap((r) => BROUGHT[r]), ...(view.ending?.companions ?? [])]);
  const marks = view.marks ?? [];
  if (
    (finished.includes('forest') && at > 0 && marks.includes('nara')) ||
    (finished.includes('swamp') && marks.includes('nara-resgatada')) ||
    // no último final, é o Aldren que a traz
    (marks.includes('final-desarmado') && marks.includes('nara-fica')) ||
    marks.includes('nara-voltou')
  )
    back.add('nara');
  return [...back];
}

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

  const present = computed(() => new Set(presentVignettes(companionsBack(view.value))));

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
