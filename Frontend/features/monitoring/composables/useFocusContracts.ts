// Contratos de foco do modo Carrasco (Fase 13, itens 12, 14, 17 e 18). Só a aba "Contrato" usa isto.
import { ref } from 'vue';
import { toApiError } from '~/composables/api/http';
import { useApiFetch } from '~/composables/useApiFetch';
import type { DopamineCategoryId } from '~/composables/useMonitoring';
import { getUserId } from '~/composables/utils/userId';

export type FocusContractState =
  'scheduled' | 'active' | 'kept' | 'broken' | 'cancelled' | 'left-early' | 'emergency';

export interface FocusContractView {
  id: string;
  state: FocusContractState;
  startsAt: string;
  endsAt: string;
  endedAt: string | null;
  endReason: string | null;
  categories: DopamineCategoryId[];
  waitMinutes: number;
  weeklyExitLimit: number;
  exit: { readyAt: string; expiresAt: string } | null;
  breaches: Array<{ kind: string; label: string; at: string }>;
  passes: number;
  /** XP que ele rendeu; `null` enquanto não foi acertado (10 min depois do fim). */
  bonusXp: number | null;
}

export interface FocusContractsView {
  open: FocusContractView[];
  recent: FocusContractView[];
  exitsUsed: number;
  exitPhrase: string;
  /** O que os contratos mudam no jogo, com as configurações de agora. */
  stakes: { bonus: boolean; exitPenalty: boolean; penaltyUntil: string | null };
  fixedAllowlist: Array<{ label: string; items: Array<{ matchType: string; pattern: string }> }>;
}

export interface NewFocusContract {
  startsAt: string;
  endsAt: string;
  categories: DopamineCategoryId[];
  waitMinutes: number;
  weeklyExitLimit: number;
}

export function useFocusContracts() {
  const { get, post, remove } = useApiFetch();
  const contracts = ref<FocusContractsView | null>(null);
  const failed = ref(false);
  const busy = ref(false);
  const error = ref('');

  const base = () => `/monitoring/${encodeURIComponent(getUserId())}/guardian/contracts`;
  const one = (id: string) => `${base()}/${encodeURIComponent(id)}`;

  async function load() {
    try {
      const view = await get<FocusContractsView>(base());
      if (Array.isArray(view?.open)) contracts.value = view;
      failed.value = !contracts.value;
    } catch {
      // com algo já na tela, uma falha de rede não esconde o contrato
      failed.value = !contracts.value;
    }
  }

  /** Toda mudança devolve o estado novo. `false` se não deu, com o motivo em `error`. */
  async function change(action: () => Promise<FocusContractsView>): Promise<boolean> {
    busy.value = true;
    error.value = '';
    try {
      contracts.value = await action();
      return true;
    } catch (err: unknown) {
      error.value = toApiError(err).serverMessage || 'Não deu certo agora. Tente de novo.';
      return false;
    } finally {
      busy.value = false;
    }
  }

  return {
    contracts,
    failed,
    busy,
    error,
    load,
    create: (contract: NewFocusContract) =>
      change(() => post<FocusContractsView>(base(), { ...contract, confirmed: true })),
    cancel: (id: string) => change(() => remove<FocusContractsView>(one(id))),
    requestExit: (id: string) => change(() => post<FocusContractsView>(`${one(id)}/exit`, {})),
    withdrawExit: (id: string) => change(() => remove<FocusContractsView>(`${one(id)}/exit`)),
    confirmExit: (id: string, phrase: string) =>
      change(() => post<FocusContractsView>(`${one(id)}/exit/confirm`, { phrase })),
    emergency: (id: string, reason: string) =>
      change(() =>
        post<FocusContractsView>(`${one(id)}/emergency`, reason.trim() ? { reason: reason.trim() } : {}),
      ),
  };
}
