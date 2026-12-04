// Personagem do jogo (Fase 6): o snapshot de `GET /character/:userId`. Estado único para o app inteiro, como o
// `useSettings`: quem chama `useCharacter()` vê o mesmo objeto. O fuso do navegador vai junto em toda leitura, para o
// servidor contar os dias locais (streak, HP, triviais do dia).
import { computed, ref } from 'vue';
import { useApiFetch } from './useApiFetch';
import { getUserId } from './utils/userId';
import type { CharacterSnapshot, LedgerEntryView } from './utils/character';

const snapshot = ref<CharacterSnapshot | null>(null);
const loading = ref(false);
const failed = ref(false);
let inflight: Promise<void> | null = null;

/** Volta ao estado de antes de carregar (usado nos testes). */
export function resetCharacterState() {
  snapshot.value = null;
  loading.value = false;
  failed.value = false;
  inflight = null;
}

const tzOffset = () => new Date().getTimezoneOffset();

export const useCharacter = () => {
  const { get, post } = useApiFetch();

  const status = computed(() => snapshot.value?.status ?? 'active');
  const isActive = computed(() => status.value === 'active');

  /** Busca o snapshot de novo (depois de concluir algo, abrir a ficha...). Falha não apaga o último snapshot. */
  const fetchCharacter = async (userId: string = getUserId()) => {
    loading.value = true;
    try {
      snapshot.value = await get<CharacterSnapshot>(
        `/character/${encodeURIComponent(userId)}?tzOffsetMinutes=${tzOffset()}`,
      );
      failed.value = false;
    } catch (error) {
      failed.value = true;
      console.error('Falha ao carregar o personagem:', error);
    } finally {
      loading.value = false;
    }
  };

  /** Busca na primeira vez e reaproveita depois; chamadas ao mesmo tempo dividem a mesma requisição. */
  const ensureCharacter = (userId: string = getUserId()) => {
    if (snapshot.value) return Promise.resolve();
    inflight ??= fetchCharacter(userId).finally(() => {
      inflight = null;
    });
    return inflight;
  };

  /** Últimos lançamentos (o que rendeu XP, moedas ou HP). */
  const fetchLedger = async (limit = 10, userId: string = getUserId()) => {
    try {
      return await get<LedgerEntryView[]>(
        `/character/${encodeURIComponent(userId)}/ledger?limit=${limit}`,
      );
    } catch (error) {
      console.error('Falha ao carregar o histórico do jogo:', error);
      return [];
    }
  };

  /** Refaz a projeção a partir do razão (consertar um total estranho). */
  const rebuildCharacter = async (userId: string = getUserId()) => {
    await post(`/character/${encodeURIComponent(userId)}/rebuild`);
    await fetchCharacter(userId);
  };

  return {
    snapshot,
    loading,
    failed,
    status,
    isActive,
    fetchCharacter,
    refreshCharacter: fetchCharacter,
    ensureCharacter,
    fetchLedger,
    rebuildCharacter,
  };
};
