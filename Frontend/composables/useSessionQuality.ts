// "Como foi esta sessão?" (Fase 15B, item 25): a nota opcional de 1 a 5 ao fim de uma sessão de 25 min ou mais. Estado
// único do app. Quem não responder pode dar a nota depois, no diário.
import { ref } from 'vue';
import { useApi } from '~/composables/api/useApi';
import { useSettings } from '~/composables/useSettings';
import { notify } from '~/composables/ui/useNotice';
import type { SessionRecord } from '~/composables/utils/pomodoroMachine';

export const RATABLE_SECONDS = 25 * 60;
/** Sessão que ficou na fila sem internet e só chegou agora não pergunta mais. */
export const FRESH_MS = 5 * 60_000;

export interface QualityPrompt {
  sessionId: string;
  taskId: string | null;
  at: number;
}

const prompt = ref<QualityPrompt | null>(null);
let concluded: { taskId: string; at: number } | null = null;

/** A tarefa terminou: o painel de feedback já pergunta sobre ela, então a sessão que a concluiu não pede nota. */
export function skipQualityOf(taskId: string): void {
  concluded = { taskId, at: Date.now() };
  if (prompt.value?.taskId === taskId) prompt.value = null;
}

/** Chamado quando o servidor confirma uma sessão. */
export function offerQualityFor(saved: unknown, record: SessionRecord): void {
  const sessionId = (saved as { _id?: unknown } | null)?._id;
  if (typeof sessionId !== 'string' || record.kind.endsWith('break')) return;
  if (record.actualSeconds < RATABLE_SECONDS) return;
  if (Date.now() - Date.parse(record.endedAt) > FRESH_MS) return;
  if (record.taskId === concluded?.taskId && Date.parse(record.endedAt) <= concluded.at) return;
  if (useSettings().effective.value.rpePromptEnabled === false) return;
  prompt.value = { sessionId, taskId: record.taskId, at: Date.now() };
}

export const useSessionQuality = () => {
  const dismiss = () => {
    prompt.value = null;
  };
  const answer = async (quality: number | null) => {
    const sessionId = prompt.value?.sessionId;
    dismiss();
    if (!sessionId || quality === null) return;
    const { error } = await useApi(`/journal/sessions/${sessionId}/quality`).patch({ quality });
    if (error) notify('Não foi possível guardar a nota agora. Ela pode ser dada no diário.', 'info');
  };
  return { prompt, answer, dismiss };
};
