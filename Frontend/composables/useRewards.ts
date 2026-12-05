// Recompensas reais do usuário (Fase 6, itens 6 e 7): o cadastro e a compra com moedas. Estado único para o app
// inteiro, como o `useCharacter`. Depois de uma compra, o snapshot do personagem é atualizado (as moedas mudam).
import { computed, ref } from 'vue';
import { useApiFetch } from './useApiFetch';
import { getUserId } from './utils/userId';
import { notify } from './ui/useNotice';
import { useCharacter } from './useCharacter';

export interface Reward {
  id: string;
  name: string;
  description: string;
  price: number;
  /** Compras por semana (0 = sem limite). */
  weeklyLimit: number;
  active: boolean;
  boughtThisWeek: number;
}

export type RewardInput = Pick<Reward, 'name' | 'price'> &
  Partial<Pick<Reward, 'description' | 'weeklyLimit' | 'active'>>;

const rewards = ref<Reward[]>([]);
const loading = ref(false);
const loaded = ref(false);

/** Volta ao estado de antes de carregar (usado nos testes). */
export function resetRewardsState() {
  rewards.value = [];
  loading.value = false;
  loaded.value = false;
}

const serverMessage = (error: unknown): string | null => {
  const data = (error as { data?: { message?: unknown } })?.data;
  const message = Array.isArray(data?.message) ? data?.message[0] : data?.message;
  return typeof message === 'string' && message ? message : null;
};

/** Pode comprar? Devolve o motivo quando não pode (sem saldo, limite da semana, desativada). */
export function purchaseBlocker(reward: Reward, coins: number): string | null {
  if (!reward.active) return 'Desativada';
  if (reward.weeklyLimit > 0 && reward.boughtThisWeek >= reward.weeklyLimit) {
    return 'Limite da semana atingido';
  }
  const missing = reward.price - Math.max(0, coins);
  if (missing > 0) return missing === 1 ? 'Falta 1 moeda' : `Faltam ${missing} moedas`;
  return null;
}

export const useRewards = () => {
  const { get, post, patch, remove } = useApiFetch();
  const base = (userId: string) => `/rewards/${encodeURIComponent(userId)}`;

  const activeRewards = computed(() => rewards.value.filter((r) => r.active));

  const fetchRewards = async (userId: string = getUserId()) => {
    loading.value = true;
    try {
      rewards.value = await get<Reward[]>(base(userId));
      loaded.value = true;
    } catch (error) {
      console.error('Falha ao carregar as recompensas:', error);
    } finally {
      loading.value = false;
    }
  };

  const ensureRewards = (userId: string = getUserId()) =>
    loaded.value ? Promise.resolve() : fetchRewards(userId);

  const createReward = async (input: RewardInput, userId: string = getUserId()) => {
    try {
      const created = await post<Reward>(base(userId), input);
      rewards.value = [...rewards.value, created];
      return created;
    } catch (error) {
      notify(serverMessage(error) ?? 'Não foi possível cadastrar a recompensa.', 'error');
      return null;
    }
  };

  const updateReward = async (id: string, input: Partial<RewardInput>, userId: string = getUserId()) => {
    try {
      const updated = await patch<Reward>(`${base(userId)}/${encodeURIComponent(id)}`, input);
      rewards.value = rewards.value.map((r) => (r.id === id ? updated : r));
      return updated;
    } catch (error) {
      notify(serverMessage(error) ?? 'Não foi possível salvar a recompensa.', 'error');
      return null;
    }
  };

  const deleteReward = async (id: string, userId: string = getUserId()) => {
    try {
      await remove(`${base(userId)}/${encodeURIComponent(id)}`);
      rewards.value = rewards.value.filter((r) => r.id !== id);
      return true;
    } catch (error) {
      notify(serverMessage(error) ?? 'Não foi possível apagar a recompensa.', 'error');
      return false;
    }
  };

  /** Compra na loja: o servidor confere saldo e limite; a mensagem dele aparece se recusar. */
  const redeemReward = async (id: string, userId: string = getUserId()) => {
    try {
      const result = await post<{ reward: Reward; coins: number }>(
        `${base(userId)}/${encodeURIComponent(id)}/redeem`,
      );
      rewards.value = rewards.value.map((r) => (r.id === id ? result.reward : r));
      notify(`✦ Recompensa resgatada: ${result.reward.name}. Aproveite! ✦`, 'success');
      const { snapshot, refreshCharacter } = useCharacter();
      if (snapshot.value) snapshot.value = { ...snapshot.value, coins: result.coins };
      void refreshCharacter(userId).catch(() => undefined);
      return true;
    } catch (error) {
      notify(serverMessage(error) ?? 'Não foi possível resgatar a recompensa.', 'info');
      return false;
    }
  };

  return {
    rewards,
    activeRewards,
    loading,
    fetchRewards,
    ensureRewards,
    createReward,
    updateReward,
    deleteReward,
    redeemReward,
  };
};
