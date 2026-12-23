// Personagem do jogo (Fase 6): o snapshot de `GET /character/:userId`. Estado único para o app inteiro, como o
// `useSettings`: quem chama `useCharacter()` vê o mesmo objeto. O fuso do navegador vai junto em toda leitura, para o
// servidor contar os dias locais (streak, HP, triviais do dia).
import { computed, ref } from 'vue';
import { useApiFetch } from './useApiFetch';
import { KEPT_NOTICE, rememberMood, rememberMorning } from './offline/answers';
import { withMood, withMorning } from './offline/snapshot';
import { sendOrKeep } from './offline/outbox';
import { getUserId } from './utils/userId';
import { notify } from './ui/useNotice';
import { newlyDoneMissions, newlyUnlocked, surpriseBonusLine } from './utils/character';
import type { DayChoice, Disposition, SleepReply } from './utils/dayEnergy';
import type { StressLevel } from './utils/vitals';
import type { CharacterClassId, CharacterSnapshot, LedgerEntryView, Mood } from './utils/character';

const snapshot = ref<CharacterSnapshot | null>(null);
const loading = ref(false);
const failed = ref(false);
let inflight: Promise<void> | null = null;
let refreshTimer: ReturnType<typeof setTimeout> | null = null;

/** Volta ao estado de antes de carregar (usado nos testes). */
export function resetCharacterState() {
  snapshot.value = null;
  loading.value = false;
  failed.value = false;
  inflight = null;
  if (refreshTimer) clearTimeout(refreshTimer);
  refreshTimer = null;
}

/** O snapshot atual, só leitura e sem chamada de rede (para quem só precisa saber o estado do jogo). */
export const currentCharacter = computed(() => snapshot.value);

/** Espera do servidor: o XP entra por um listener assíncrono, logo depois da conclusão. */
export const REFRESH_DELAY_MS = 900;

/**
 * Pede um snapshot novo daqui a pouco (depois de concluir uma tarefa ou registrar um foco), juntando pedidos seguidos
 * num só. Só age se o personagem já foi carregado: sem ele (testes, SSR), não faz nada.
 */
export function scheduleCharacterRefresh(delayMs: number = REFRESH_DELAY_MS) {
  if (!snapshot.value || typeof window === 'undefined') return;
  if (refreshTimer) clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => {
    refreshTimer = null;
    void useCharacter()
      .fetchCharacter()
      .catch(() => undefined);
  }, delayMs);
}

/** Avisos que dependem de comparar dois snapshots: bônus surpresa (item 11) e ruído (item 24). */
function announceChanges(previous: CharacterSnapshot | null, next: CharacterSnapshot) {
  if (!previous || next.status !== 'active') return;
  const bonus = surpriseBonusLine(next);
  if (bonus && next.lastReward?.key !== previous.lastReward?.key) notify(`✦ ${bonus} ✦`, 'success');
  for (const mission of newlyDoneMissions(previous, next)) {
    notify(`✦ Missão cumprida: ${mission.title} (+${mission.xp} XP) ✦`, 'success');
  }
  for (const achievement of newlyUnlocked(previous, next)) {
    notify(`✦ Conquista: ${achievement.name}! ✦`, 'success');
  }
  if (next.noise?.warning && !previous.noise?.warning) {
    const name = next.noise.suggestion?.name;
    notify(
      name
        ? `Isso está virando ruído. Que tal uma missão profunda: "${name}"?`
        : 'Isso está virando ruído. Que tal uma missão profunda?',
      'info',
    );
  }
}

/** A mensagem do servidor num erro do `$fetch` (ex.: "Dá para marcar de novo em 20 min."). */
const serverMessage = (error: unknown): string | null => {
  const data = (error as { data?: { message?: unknown } })?.data;
  const message = Array.isArray(data?.message) ? data?.message[0] : data?.message;
  return typeof message === 'string' && message ? message : null;
};

const tzOffset = () => new Date().getTimezoneOffset();

export const useCharacter = () => {
  const { get, post } = useApiFetch();

  const status = computed(() => snapshot.value?.status ?? 'active');
  const isActive = computed(() => status.value === 'active');

  /** Busca o snapshot de novo (depois de concluir algo, abrir a ficha...). Falha não apaga o último snapshot. */
  const fetchCharacter = async (userId: string = getUserId()) => {
    loading.value = true;
    try {
      const previous = snapshot.value;
      const next = await get<CharacterSnapshot>(
        `/character/${encodeURIComponent(userId)}?tzOffsetMinutes=${tzOffset()}`,
      );
      snapshot.value = next;
      failed.value = false;
      announceChanges(previous, next);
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

  /**
   * Check-in manual (item 2). Devolve `true` se marcou; no limite de um por hora, mostra a mensagem do servidor.
   */
  const checkIn = async (mood: Mood, userId: string = getUserId()) => {
    const path = `/character/${encodeURIComponent(userId)}/check-in`;
    const at = new Date().toISOString();
    try {
      const result = await sendOrKeep(() => post<CharacterSnapshot>(path, { mood }), {
        kind: 'mood',
        method: 'POST',
        path,
        body: { mood, at },
        at,
      });
      if (result.kept) {
        await rememberMood(userId, mood, at);
        if (snapshot.value) snapshot.value = withMood(snapshot.value, mood, at);
        notify(KEPT_NOTICE, 'info');
      } else snapshot.value = result.data;
      return true;
    } catch (error) {
      notify(serverMessage(error) ?? 'Não foi possível marcar o check-in agora.', 'info');
      return false;
    }
  };

  /** Aceitar o modo vitórias pequenas (item 20) por 24, 48 ou 72 h. */
  const startSmallWins = async (hours: number, userId: string = getUserId()) => {
    try {
      snapshot.value = await post<CharacterSnapshot>(
        `/character/${encodeURIComponent(userId)}/small-wins`,
        { hours },
      );
      return true;
    } catch (error) {
      notify(serverMessage(error) ?? 'Não foi possível ligar o modo vitórias pequenas.', 'info');
      return false;
    }
  };

  /** Recusar a oferta ou encerrar o modo antes da hora. */
  const stopSmallWins = async (userId: string = getUserId()) => {
    try {
      snapshot.value = await post<CharacterSnapshot>(
        `/character/${encodeURIComponent(userId)}/small-wins/stop`,
      );
      return true;
    } catch (error) {
      notify(serverMessage(error) ?? 'Não foi possível encerrar o modo agora.', 'info');
      return false;
    }
  };

  /** Refaz a projeção a partir do razão (consertar um total estranho). */
  const rebuildCharacter = async (userId: string = getUserId()) => {
    await post(`/character/${encodeURIComponent(userId)}/rebuild`);
    await fetchCharacter(userId);
  };

  /** Troca a classe metodológica (1× por dia, fora de combate ativo). */
  const switchClass = async (classId: CharacterClassId, userId: string = getUserId()) => {
    try {
      snapshot.value = await post<CharacterSnapshot>(`/character/${encodeURIComponent(userId)}/class`, {
        classId,
      });
      return true;
    } catch (error) {
      notify(serverMessage(error) ?? 'Não foi possível trocar de classe agora.', 'info');
      return false;
    }
  };

  /** Envia o nível discreto manual de energia (0–100) para a porta EnergyReader do servidor. */
  const setManualEnergy = async (level: number, userId: string = getUserId()) => {
    try {
      snapshot.value = await post<CharacterSnapshot>(`/character/${encodeURIComponent(userId)}/energy`, {
        level: Math.round(level),
      });
      return true;
    } catch {
      return false;
    }
  };

  /** Check-in da manhã (Fase 14): sono e disposição viram a Energia do dia. */
  const dayCheckIn = async (
    sleep: SleepReply,
    disposition: Disposition,
    userId: string = getUserId(),
  ) => {
    const path = `/character/${encodeURIComponent(userId)}/day-checkin`;
    const at = new Date().toISOString();
    try {
      const result = await sendOrKeep(() => post<CharacterSnapshot>(path, { sleep, disposition }), {
        kind: 'morning',
        method: 'POST',
        path,
        body: { sleep, disposition, at },
        at,
      });
      if (result.kept) {
        await rememberMorning(userId, sleep, disposition);
        if (snapshot.value) snapshot.value = withMorning(snapshot.value, sleep, disposition);
        notify(KEPT_NOTICE, 'info');
      } else snapshot.value = result.data;
      return true;
    } catch (error) {
      notify(serverMessage(error) ?? 'Não foi possível guardar o check-in agora.', 'info');
      return false;
    }
  };

  /** Aceitar o Berserk ou dispensar o modo do dia, só por hoje. */
  const chooseDayMode = async (choice: DayChoice, userId: string = getUserId()) => {
    try {
      snapshot.value = await post<CharacterSnapshot>(
        `/character/${encodeURIComponent(userId)}/day-mode`,
        { choice },
      );
      return true;
    } catch (error) {
      notify(serverMessage(error) ?? 'Não foi possível mudar o modo do dia agora.', 'info');
      return false;
    }
  };

  /** Check-in opcional de estresse (Fase 14), um por período do dia. */
  const stressCheckIn = async (level: StressLevel, userId: string = getUserId()) => {
    try {
      snapshot.value = await post<CharacterSnapshot>(`/character/${encodeURIComponent(userId)}/stress`, {
        level,
      });
      return true;
    } catch (error) {
      notify(serverMessage(error) ?? 'Não foi possível guardar a resposta agora.', 'info');
      return false;
    }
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
    checkIn,
    startSmallWins,
    stopSmallWins,
    switchClass,
    setManualEnergy,
    dayCheckIn,
    chooseDayMode,
    stressCheckIn,
    fetchLedger,
    rebuildCharacter,
  };
};
