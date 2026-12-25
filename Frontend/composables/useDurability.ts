// Durabilidade da base (Fase 9, Fatia 4): pilares Sono, Alimentação e Ordem, toque matinal, bypass diário e dívida.
import { computed, ref } from 'vue';
import { useApiFetch } from './useApiFetch';
import { getUserId } from './utils/userId';
import { currentCharacter, scheduleCharacterRefresh } from './useCharacter';

export type DurabilityPillar = 'sleep' | 'food' | 'order';
export type SleepAnswer = 'good' | 'ok' | 'bad';

export interface PillarStatus {
  value: number;
  calibrating: boolean;
  daysWithData: number;
}

export interface DebtSuggestion {
  taskId: string | null;
  pillar: DurabilityPillar;
  title: string;
}

export interface DurabilityState {
  enabled: boolean;
  value: number;
  pillars: Record<DurabilityPillar, PillarStatus>;
  damaged: boolean;
  bypassToday: boolean;
  sleepAnsweredToday: boolean;
  debt: {
    weakestPillars: DurabilityPillar[];
    suggestions: DebtSuggestion[];
  } | null;
  /** A dívida está tirando as missões pesadas das sugestões de hoje? */
  holdsHeavy: boolean;
  noDataDays: number | null;
}

const durabilityRef = ref<DurabilityState | null>(null);
const loadingRef = ref(false);
const busyRef = ref(false);

/** Volta ao estado inicial (usado nos testes). */
export function resetDurabilityState() {
  durabilityRef.value = null;
  loadingRef.value = false;
  busyRef.value = false;
}

export const useDurability = () => {
  const { get, post } = useApiFetch();

  const state = computed<DurabilityState | null>(() => {
    if (durabilityRef.value) return durabilityRef.value;
    const fromChar = (currentCharacter.value as { durability?: DurabilityState | null } | null)
      ?.durability;
    return fromChar ?? null;
  });

  const fetchDurability = async (userId: string = getUserId()) => {
    loadingRef.value = true;
    try {
      durabilityRef.value = await get<DurabilityState>(`/durability/${encodeURIComponent(userId)}`);
      return durabilityRef.value;
    } catch {
      return null;
    } finally {
      loadingRef.value = false;
    }
  };

  /** Toque matinal de sono (bem 85, mais ou menos 60, mal 30). */
  const recordSleep = async (answer: SleepAnswer, userId: string = getUserId()) => {
    busyRef.value = true;
    try {
      durabilityRef.value = await post<DurabilityState>(
        `/durability/${encodeURIComponent(userId)}/signals`,
        { pillar: 'sleep', answer },
      );
      // a Energia do dia e o XP de descanso leem a mesma resposta
      scheduleCharacterRefresh();
      return durabilityRef.value;
    } finally {
      busyRef.value = false;
    }
  };

  /** Dispensa a penalidade de Durabilidade apenas para o dia de hoje. */
  const bypass = async (userId: string = getUserId()) => {
    busyRef.value = true;
    try {
      durabilityRef.value = await post<DurabilityState>(
        `/durability/${encodeURIComponent(userId)}/bypass`,
        {},
      );
      return durabilityRef.value;
    } finally {
      busyRef.value = false;
    }
  };

  /** Só por hoje, as missões pesadas voltam às sugestões, mesmo com a dívida de manutenção. */
  const showHeavy = async (userId: string = getUserId()) => {
    busyRef.value = true;
    try {
      durabilityRef.value = await post<DurabilityState>(
        `/durability/${encodeURIComponent(userId)}/show-heavy`,
        {},
      );
      // o plano do dia segue o personagem, e é ele quem pede as sugestões de novo
      scheduleCharacterRefresh(0);
      return durabilityRef.value;
    } finally {
      busyRef.value = false;
    }
  };

  return {
    state,
    loading: loadingRef,
    busy: busyRef,
    fetchDurability,
    recordSleep,
    bypass,
    showHeavy,
  };
};
