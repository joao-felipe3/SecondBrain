// Anuncia o butim que o servidor sorteou ao concluir uma missão difícil. O snapshot do personagem traz os últimos
// butins; os que o usuário ainda não viu abrem a tela de revelação, um de cada vez. Os já vistos ficam no
// `localStorage` (como o resto do que é só deste navegador).
import { computed, ref, watch } from 'vue';
import { currentCharacter } from '~/composables/useCharacter';
import type { LootDropView } from '~/composables/utils/character';

export const LOOT_SEEN_KEY = 'secondbrain:loot:seen';

const pendingDrop = ref<LootDropView | null>(null);
/** A tela do butim está aberta? (só leitura, para quem precisa esperar por ela) */
export const isLootDropOpen = computed(() => pendingDrop.value !== null);
let seen: Set<string> | null = null;

const loadSeen = (): Set<string> | null => {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(LOOT_SEEN_KEY);
    return raw ? new Set(JSON.parse(raw) as string[]) : null;
  } catch {
    return null;
  }
};

const saveSeen = () => {
  if (typeof window === 'undefined' || !seen) return;
  try {
    window.localStorage.setItem(LOOT_SEEN_KEY, JSON.stringify([...seen].slice(-200)));
  } catch {
    // sem localStorage: só reabre depois de recarregar
  }
};

/** Volta ao estado de antes de carregar (usado nos testes). */
export function resetLootDrops() {
  pendingDrop.value = null;
  seen = null;
}

/**
 * Olha os butins do snapshot. Na primeira vez que este navegador lê o jogo, tudo o que já existe conta como visto
 * (butim antigo não abre de surpresa); depois, o mais antigo ainda não visto vira o `pendingDrop`.
 */
export function syncLootDrops(drops: LootDropView[] | undefined) {
  if (!drops) return;
  if (seen === null) {
    const stored = loadSeen();
    if (stored === null) {
      seen = new Set(drops.map((d) => d.id));
      saveSeen();
      return;
    }
    seen = stored;
  }
  if (pendingDrop.value) return;
  const unseen = drops.filter((d) => !seen!.has(d.id));
  pendingDrop.value = unseen[unseen.length - 1] ?? null;
}

/** O usuário viu o butim: marca como visto e mostra o próximo, se houver. */
export function dismissDrop() {
  const drop = pendingDrop.value;
  if (!drop) return;
  seen = (seen ?? new Set()).add(drop.id);
  saveSeen();
  pendingDrop.value = null;
  syncLootDrops(currentCharacter.value?.lootDrops);
}

/** Liga o snapshot ao anúncio. Montado uma vez em `app.vue`. */
export function useLootDrops() {
  watch(
    () => currentCharacter.value?.lootDrops,
    (drops) => syncLootDrops(drops),
    { immediate: true },
  );
  return { pendingDrop, dismissDrop };
}
