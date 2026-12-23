// Trava das fontes e passes das recompensas (extensão da Fase 6). Quem tranca é o Guardião do computador; aqui ficam o
// combinado e os passes. Estado único: a Taverna e a aba do Guardião mostram a mesma coisa.
import { ref } from 'vue';
import { toApiError } from './api/http';
import { useApiFetch } from './useApiFetch';
import { getUserId } from './utils/userId';
import type { LockSource } from './utils/lockSources';

export interface RewardPass {
  id: string;
  kind: 'paid' | 'free';
  rewardId: string;
  name: string;
  sources: LockSource[];
  minutes: number;
  remainingMs: number;
  /** ms desde 1970; `null` parado. */
  runningUntil: number | null;
  /** Já começou hoje: o que sobra só vale até o fim do dia. */
  started: boolean;
}

export interface SourceLockView {
  enabled: boolean;
  expired: boolean;
  expiresAt: string | null;
  includeOffDays: boolean;
  dailyLimitMinutes: number;
  pending: {
    fromDay: string;
    enabled?: false;
    includeOffDays?: false;
    dailyLimitMinutes?: number;
  } | null;
  /** A trava que vale agora, ou `null` com as fontes abertas. */
  current: { day: string; startsAt: number; endsAt: number } | null;
  sources: Array<LockSource & { rewardId: string }>;
  released: 'emergency' | 'wellbeing' | null;
  canRest: boolean;
  passes: RewardPass[];
  usedMinutes: number;
  freeAvailable: boolean;
  heldBy: 'focus' | 'contract' | null;
  guardian: { connected: boolean; extension: boolean | null; paused: boolean };
}

export interface SourceLockChange {
  enabled?: boolean;
  confirmed?: boolean;
  includeOffDays?: boolean;
  dailyLimitMinutes?: number;
}

const lock = ref<SourceLockView | null>(null);
const failed = ref(false);
const busy = ref(false);
const error = ref('');

/** Volta ao estado de antes de carregar (usado nos testes). */
export function resetSourceLockState() {
  lock.value = null;
  failed.value = false;
  busy.value = false;
  error.value = '';
}

export function useSourceLock() {
  const { get, post, patch } = useApiFetch();
  const base = () => `/monitoring/${encodeURIComponent(getUserId())}/guardian/lock`;

  async function load() {
    try {
      const view = await get<SourceLockView>(base());
      if (Array.isArray(view?.passes)) lock.value = view;
      failed.value = !lock.value;
    } catch {
      // com algo já na tela, uma falha de rede não esconde os passes
      failed.value = !lock.value;
    }
  }

  /** Toda mudança devolve o estado novo. `false` se não deu, com o motivo em `error`. */
  async function change(action: () => Promise<SourceLockView>): Promise<boolean> {
    if (busy.value) return false;
    busy.value = true;
    error.value = '';
    try {
      lock.value = await action();
      return true;
    } catch (err: unknown) {
      error.value = toApiError(err).serverMessage || 'Não deu certo agora. Tente de novo.';
      return false;
    } finally {
      busy.value = false;
    }
  }

  return {
    lock,
    failed,
    busy,
    error,
    load,
    update: (input: SourceLockChange) => change(() => patch<SourceLockView>(base(), input)),
    start: (passId: string) =>
      change(() => post<SourceLockView>(`${base()}/passes/${encodeURIComponent(passId)}/start`, {})),
    startFree: (rewardId: string) =>
      change(() => post<SourceLockView>(`${base()}/free-pass`, { rewardId })),
    emergency: (reason: string) =>
      change(() =>
        post<SourceLockView>(`${base()}/emergency`, reason.trim() ? { reason: reason.trim() } : {}),
      ),
    rest: () => change(() => post<SourceLockView>(`${base()}/rest`, {})),
  };
}
