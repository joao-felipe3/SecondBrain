// O plano da noite (Fase 16, ADR-036): os focos que o app sugere para o dia. Nada muda no dia sem a pessoa aceitar.
import { computed, onScopeDispose, ref, watch, type Ref } from 'vue';
import { useApi } from '~/composables/api/useApi';
import { onLiveView } from '~/composables/live/useLiveUpdates';
import { onReconnect } from '~/composables/offline/connection';

export interface NightFocus {
  id: string;
  name: string;
  why: string;
  minutes: number;
  /** A janela livre em que ele entra; `null` quando a tarefa inteira não cabe em nenhuma. */
  start: number | null;
  end: number | null;
  /** Energia prevista; `null` com o jogo pausado. */
  cost: number | null;
  canSwap: boolean;
}
export interface NightPlan {
  status: 'open' | 'accepted' | 'ignored' | 'none';
  focuses: NightFocus[];
  /** Há uma troca para voltar atrás. */
  swapped: boolean;
}
export type NightChoice = 'accept' | 'swap' | 'ignore' | 'undo';
/** `''` quando deu certo; senão, o que dizer. */
export type NightAnswer = string;

const isPlan = (data: unknown): data is NightPlan => Array.isArray((data as NightPlan | null)?.focuses);

export function useNightPlan(date: Ref<string>, minute: Ref<number>) {
  const plan = ref<NightPlan | null>(null);
  const busy = ref(false);
  let requestId = 0;

  async function load(): Promise<void> {
    const id = ++requestId;
    const search = `date=${date.value}&nowMinute=${minute.value}`;
    const { data, error } = await useApi(`/day-plan/night?${search}`).get();
    if (id === requestId) plan.value = !error && isPlan(data) ? data : null;
  }

  async function answer(choice: NightChoice, taskId?: string): Promise<NightAnswer> {
    if (busy.value) return '';
    busy.value = true;
    const { data, error } = await useApi('/day-plan/night').post({
      date: date.value,
      nowMinute: minute.value,
      choice,
      focusIds: plan.value?.focuses.map(({ id }) => id) ?? [],
      ...(taskId && { taskId }),
    });
    busy.value = false;
    if (!error && isPlan(data)) {
      requestId += 1; // uma leitura pedida antes da resposta já está velha
      plan.value = data;
      return '';
    }
    const { status, message } = (error ?? {}) as { status?: number; message?: string };
    if (status !== 409) return 'Não foi possível guardar agora.';
    await load();
    return message || 'A sugestão mudou. Veja de novo.';
  }

  watch(date, () => {
    plan.value = null;
    void load();
  });
  onScopeDispose(onReconnect(() => void load()));
  // aceito, desfeito ou montado à mão em outro aparelho
  onScopeDispose(onLiveView('day-layout', () => void load()));

  return {
    load,
    answer,
    busy,
    /** Os focos à espera de resposta. */
    offered: computed(() => (plan.value?.status === 'open' ? plan.value.focuses : [])),
    swapped: computed(() => plan.value?.swapped === true),
    /** Os aceitos vêm primeiro no dia. */
    acceptedIds: computed(() =>
      plan.value?.status === 'accepted' ? plan.value.focuses.map(({ id }) => id) : [],
    ),
  };
}
