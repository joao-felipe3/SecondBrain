// Compromissos com hora (Fase 17B, item 3): "dentista, terça às 14h". Não são tarefas: não vencem nem se concluem. O
// servidor desconta deles o tempo livre do dia.
import { onScopeDispose, ref } from 'vue';
import { onReconnect } from '~/composables/offline/connection';
import { useApi } from '~/composables/api/useApi';
import { onLiveView } from '~/composables/live/useLiveUpdates';
import { notify } from '~/composables/ui/useNotice';
import { offerUndo } from '~/composables/ui/useUndo';
import type { Commitment, DayKey } from '~/features/calendar/composables/calendarDays';

export type CommitmentDraft = Omit<Commitment, 'id'> & { id?: string };

export function useCommitments() {
  const commitments = ref<Commitment[]>([]);
  let shown: { from: DayKey; to: DayKey } | null = null;
  let request = 0;

  async function loadCommitments(from: DayKey, to: DayKey) {
    shown = { from, to };
    const mine = ++request;
    const { data, error } = await useApi(`/commitments?from=${from}&to=${to}`).get<Commitment[]>();
    // uma resposta atrasada de outro período não pode sobrescrever a atual
    if (mine !== request) return;
    if (error) {
      console.error('Falha ao carregar os compromissos', error);
      return;
    }
    commitments.value = Array.isArray(data) ? data : [];
  }
  async function reload() {
    if (shown) await loadCommitments(shown.from, shown.to);
  }
  onScopeDispose(onLiveView('commitments', () => void reload()));
  onScopeDispose(onReconnect(() => void reload()));

  /** Cria (sem `id`) ou muda. Devolve o erro para o cartão mostrar, ou `null` quando deu certo. */
  async function saveCommitment({ id, ...fields }: CommitmentDraft): Promise<string | null> {
    const { error } = id
      ? await useApi(`/commitments/${id}`).patch(fields)
      : await useApi('/commitments').post(fields);
    if (error) return error.message || 'Não foi possível guardar o compromisso.';
    await reload();
    return null;
  }

  async function removeCommitment({ id, ...fields }: Commitment): Promise<void> {
    const { error } = await useApi(`/commitments/${id}`).remove();
    if (error) {
      notify('Não foi possível apagar o compromisso. Tente de novo.', 'error');
      return;
    }
    await reload();
    offerUndo({
      text: `"${fields.name}" foi apagado.`,
      undo: async () => {
        const failure = await saveCommitment(fields);
        if (failure) notify(failure, 'error');
      },
    });
  }

  return { commitments, loadCommitments, saveCommitment, removeCommitment };
}
