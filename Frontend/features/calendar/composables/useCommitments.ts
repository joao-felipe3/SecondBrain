// Compromissos com hora (Fase 17B, item 3): "dentista, terça às 14h". Não são tarefas: não vencem nem se concluem. O
// servidor desconta deles o tempo livre do dia.
import { onScopeDispose, ref } from 'vue';
import { onReconnect } from '~/composables/offline/connection';
import { useApi } from '~/composables/api/useApi';
import { onLiveView } from '~/composables/live/useLiveUpdates';
import { notify } from '~/composables/ui/useNotice';
import { offerUndo } from '~/composables/ui/useUndo';
import type { Commitment, DayKey } from '~/features/calendar/composables/calendarDays';
import type { OccurrenceScope } from '~/features/calendar/composables/commitmentRepeat';

/** Numa série, o dia que foi aberto e o que a mudança alcança. */
export interface Occurrence {
  on: DayKey;
  scope: OccurrenceScope;
}
export type CommitmentDraft = Omit<Commitment, 'id' | 'startsOn' | 'exceptions'> & {
  id?: string;
  exceptions?: DayKey[];
};

const pathOf = (id: string, which?: Occurrence) =>
  `/commitments/${id}${which ? `?on=${which.on}&scope=${which.scope}` : ''}`;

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
  async function saveCommitment(
    { id, ...fields }: Partial<CommitmentDraft>,
    which?: Occurrence,
  ): Promise<string | null> {
    const { error } = id
      ? await useApi(pathOf(id, which)).patch(fields)
      : await useApi('/commitments').post(fields);
    if (error) return error.message || 'Não foi possível guardar o compromisso.';
    await reload();
    return null;
  }

  async function removeCommitment(commitment: Commitment, which?: Occurrence): Promise<void> {
    const { id, startsOn, ...fields } = commitment;
    const { data, error } = await useApi(pathOf(id, which)).remove<{ whole?: boolean }>();
    if (error) {
      notify('Não foi possível apagar o compromisso. Tente de novo.', 'error');
      return;
    }
    await reload();
    // o que só perdeu dias volta a tê-los; o que saiu inteiro é criado de novo
    const kept = which && !data?.whole;
    const lost = which?.scope === 'one' ? { exceptions: fields.exceptions } : { repeat: fields.repeat };
    const extent = { one: ' deste dia', following: ' deste dia em diante' };
    offerUndo({
      text: `"${fields.name}" foi apagado${which ? extent[which.scope] : ''}.`,
      undo: async () => {
        const failure = await saveCommitment(kept ? { id, ...lost } : { ...fields, date: startsOn });
        if (failure) notify(failure, 'error');
      },
    });
  }

  return { commitments, loadCommitments, saveCommitment, removeCommitment };
}
