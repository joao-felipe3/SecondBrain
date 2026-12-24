// "O quanto isso drenou sua barra?" (Fase 14, item 16): a pergunta opcional depois de concluir uma missão. Estado único
// do app. Quem decide se vale perguntar (duração, limite do dia) é o servidor.
import { ref } from 'vue';
import { useApiFetch } from './useApiFetch';
import { currentCharacter, useCharacter } from './useCharacter';
import { useSettings } from './useSettings';
import { notify } from './ui/useNotice';
import { getUserId } from './utils/userId';
import type { CharacterSnapshot } from './utils/character';

export interface EffortPrompt {
  taskId: string;
  taskName: string;
  at: number;
}

const prompt = ref<EffortPrompt | null>(null);
/** A tarefa do painel de feedback aberto: a pergunta dela aparece ali, e não no cartão. */
const panelTaskId = ref<string | null>(null);
let lastOffer = 0;
let lastOfferTask = '';
/** O painel fechou antes de o servidor saber da conclusão: a pergunta já foi respondida com "agora não". */
let declinedTask = '';

/** O servidor registra a conclusão num ouvinte, um instante depois: o app pergunta de novo até ele chegar. */
export const EFFORT_ASK_DELAYS_MS = [1500, 3000, 5000];

export function resetEffortPrompt() {
  prompt.value = null;
  panelTaskId.value = null;
  lastOffer += 1;
  lastOfferTask = '';
  declinedTask = '';
}

const url = (path: string) => `/effort/${encodeURIComponent(getUserId())}/${path}`;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Chamado pelo store das tarefas ao concluir uma. Falha silenciosa: é só uma pergunta. */
export async function offerEffortFor(task: Record<string, unknown> | null | undefined): Promise<void> {
  const id = task?._id ?? task?.id;
  if (!id || task?.kind === 'upkeep' || typeof window === 'undefined') return;
  if (currentCharacter.value?.status !== 'active') return;
  if (useSettings().effective.value.rpePromptEnabled === false) return;
  const offer = ++lastOffer;
  const taskId = String(id);
  lastOfferTask = taskId;
  if (declinedTask === taskId) return;
  for (const delay of EFFORT_ASK_DELAYS_MS) {
    await wait(delay);
    if (offer !== lastOffer) return; // outra missão foi concluída no meio
    try {
      const res = await useApiFetch().post<{ status: 'ask' | 'skip' | 'pending' }>(url('ask'), {
        taskId,
      });
      if (offer !== lastOffer) return;
      if (res?.status === 'pending') continue;
      if (res?.status === 'ask') {
        prompt.value = { taskId, taskName: String(task?.name ?? ''), at: Date.now() };
      }
    } catch {
      // sem servidor, sem pergunta
    }
    return;
  }
}

export const useEffortPrompt = () => {
  const dismiss = () => {
    prompt.value = null;
  };

  const openPanel = (taskId: string) => {
    panelTaskId.value = taskId;
    declinedTask = '';
  };
  /** Fechar o painel responde "agora não": nem a pergunta aberta nem a que ainda vinha viram um cartão depois. */
  const closePanel = (taskId: string) => {
    if (panelTaskId.value !== taskId) return;
    const asked = lastOfferTask === taskId;
    if (prompt.value && prompt.value.taskId !== taskId) panelTaskId.value = null;
    else resetEffortPrompt();
    if (!asked) declinedTask = taskId;
  };

  const answer = async (rpe: number) => {
    const taskId = prompt.value?.taskId;
    if (!taskId) return;
    dismiss();
    try {
      useCharacter().snapshot.value = await useApiFetch().post<CharacterSnapshot>(url('answer'), {
        taskId,
        rpe,
      });
    } catch {
      notify('Não foi possível guardar a resposta agora.', 'info');
    }
  };

  return { prompt, panelTaskId, openPanel, closePanel, answer, dismiss };
};
