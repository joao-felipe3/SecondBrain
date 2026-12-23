import { computed, ref } from 'vue';
import { useApiFetch } from '~/composables/useApiFetch';
import { newLocalId, outboxItems, sendOrKeep } from '~/composables/offline/outbox';
import { useSettings } from '~/composables/useSettings';
import { getUserId } from '~/composables/utils/userId';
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
const filter = ref<'inbox' | 'archived'>('inbox');
const items = ref<BrainDumpEntry[]>([]);
const counts = ref({ inbox: 0, parkingLot: 0, converted: 0 });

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
      }>(`/cognitive/${getUserId()}/brain-dump?status=${filter.value}`);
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
        if (filter.value === 'inbox') items.value = [created, ...items.value];
        counts.value = { ...counts.value, inbox: counts.value.inbox + 1 };
      }
      return created;
    } catch {
      return null;
    }
  }

  async function convert(id: string, target: 'task' | 'note' | 'parking-lot') {
    try {
      await post(`/cognitive/${getUserId()}/brain-dump/${id}/convert`, { target });
      items.value = items.value.filter((i) => i._id !== id);
      if (target === 'task') {
        try {
          await useTaskStore().loadTasks(true);
        } catch {
          // Ignora em testes
        }
      }
      await refresh();
      return true;
    } catch {
      return false;
    }
  }

  async function discard(id: string) {
    try {
      await remove(`/cognitive/${getUserId()}/brain-dump/${id}`);
      items.value = items.value.filter((i) => i._id !== id);
      await refresh();
    } catch {
      // Ignora em testes
    }
  }

  function toggleOpen(next?: boolean) {
    isOpen.value = typeof next === 'boolean' ? next : !isOpen.value;
  }

  return {
    isOpen,
    isEnabled,
    loading,
    filter,
    items,
    waiting,
    counts,
    refresh,
    capture,
    convert,
    discard,
    toggleOpen,
  };
}
