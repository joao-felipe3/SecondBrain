import { computed, ref } from 'vue';
import { useApiFetch } from '~/composables/useApiFetch';
import { newLocalId, outboxItems, sendOrKeep } from '~/composables/offline/outbox';
import { useSettings } from '~/composables/useSettings';
import { getUserId } from '~/composables/utils/userId';
import { notify } from '~/composables/ui/useNotice';
import { offerUndo } from '~/composables/ui/useUndo';
import { openNote, refreshNotes } from '~/composables/useNotes';
import { apiErrorMessage } from '~/composables/api/http';
import { useTaskStore } from '~/stores/task';

export interface BrainDumpEntry {
  _id: string;
  text: string;
  source: 'manual' | 'focus-intrusion';
  status: 'inbox' | 'converted' | 'archived';
  convertedToType: 'task' | 'note' | 'parking-lot' | null;
  convertedToId: string | null;
  createdAt?: string;
}

const isOpen = ref(false);
const loading = ref(false);
const items = ref<BrainDumpEntry[]>([]);
const counts = ref({ inbox: 0, parkingLot: 0, converted: 0 });
/** Pensamentos apagados na tela e ainda no prazo do "Desfazer". */
const leaving = ref<BrainDumpEntry[]>([]);

const isLeaving = (id: string) => leaving.value.some((item) => item._id === id);
const keep = (id: string) => {
  leaving.value = leaving.value.filter((item) => item._id !== id);
};

export function useBrainDump() {
  const { get, post, remove } = useApiFetch();
  const { effective } = useSettings();

  const isEnabled = computed(() => effective.value.enabledModules?.brainDump !== false);

  /** O que foi anotado sem internet e ainda está só neste aparelho. */
  const waiting = computed(() =>
    outboxItems.value
      .filter((item) => item.kind === 'brain-dump')
      .map((item) => ({ id: item.id, text: String(item.body.text ?? '') })),
  );

  async function refresh() {
    if (!isEnabled.value) return;
    loading.value = true;
    try {
      const res = await get<{
        items?: BrainDumpEntry[];
        counts?: { inbox: number; parkingLot: number; converted: number };
      }>(`/cognitive/${getUserId()}/brain-dump?status=inbox`);
      items.value = Array.isArray(res?.items) ? res.items : [];
      if (res?.counts) counts.value = res.counts;
    } catch {
      // Sem rede / testes
    } finally {
      loading.value = false;
    }
  }

  async function capture(
    text: string,
    source: BrainDumpEntry['source'] = 'manual',
  ): Promise<Pick<BrainDumpEntry, '_id' | 'text' | 'source' | 'status' | 'createdAt'> | null> {
    const clean = text.trim();
    if (!clean) return null;
    const path = `/cognitive/${getUserId()}/brain-dump`;
    const at = new Date().toISOString();
    const body = { text: clean, source, clientId: newLocalId() };
    try {
      const result = await sendOrKeep(() => post<BrainDumpEntry>(path, body), {
        kind: 'brain-dump',
        method: 'POST',
        path,
        body: { ...body, capturedAt: at },
        at,
      });
      if (result.kept)
        return { _id: body.clientId, text: clean, source, status: 'inbox', createdAt: at };
      const created = result.data;
      if (created?._id) {
        items.value = [created, ...items.value];
        counts.value = { ...counts.value, inbox: counts.value.inbox + 1 };
      }
      return created;
    } catch {
      return null;
    }
  }

  async function convert(
    id: string,
    target: 'task' | 'note' | 'parking-lot',
    /** Só para a tarefa: sem prazo, amanhã; sem projeto, o Cotidiano. */
    choice: { deadline?: string | null; projectId?: string } = {},
  ) {
    try {
      const converted = await post<{ createdId?: string }>(
        `/cognitive/${getUserId()}/brain-dump/${id}/convert`,
        { target, ...choice },
      );
      items.value = items.value.filter((i) => i._id !== id);
      if (target === 'task') {
        try {
          await useTaskStore().loadTasks(true);
        } catch {
          // Ignora em testes
        }
      }
      if (target === 'note') {
        refreshNotes();
        const noteId = converted?.createdId;
        notify('Guardado nas Notas, na Biblioteca.', 'success', {
          action: noteId ? { label: 'Abrir', run: () => void openNote(noteId) } : undefined,
        });
      }
      await refresh();
      return true;
    } catch (error) {
      notify(
        apiErrorMessage(error, 'Não foi possível converter agora. O pensamento continua aqui.'),
        'error',
      );
      return false;
    }
  }

  /** Apaga de verdade, esteja na Entrada ou em "Um dia". */
  async function removeThought(id: string): Promise<boolean> {
    try {
      await remove(`/cognitive/${getUserId()}/brain-dump/${id}`);
      items.value = items.value.filter((i) => i._id !== id);
      return true;
    } catch {
      return false;
    }
  }

  /** Sai da lista já; só é apagado de verdade quando o prazo do "Desfazer" acaba. */
  function discard(id: string) {
    const item = items.value.find((i) => i._id === id);
    if (!item || isLeaving(id)) return;
    leaving.value = [...leaving.value, item];
    offerUndo({
      text: 'Pensamento apagado.',
      undo: () => keep(id),
      commit: async () => {
        if (await removeThought(id)) await refresh();
        else notify('Não foi possível apagar o pensamento agora.', 'error');
        keep(id);
      },
    });
  }

  const shownItems = computed(() => items.value.filter((item) => !isLeaving(item._id)));
  const shownCounts = computed(() => ({
    ...counts.value,
    inbox: Math.max(0, counts.value.inbox - leaving.value.length),
  }));

  function toggleOpen(next?: boolean) {
    isOpen.value = typeof next === 'boolean' ? next : !isOpen.value;
  }

  return {
    isOpen,
    isEnabled,
    loading,
    items: shownItems,
    waiting,
    counts: shownCounts,
    refresh,
    capture,
    convert,
    discard,
    removeThought,
    toggleOpen,
  };
}
