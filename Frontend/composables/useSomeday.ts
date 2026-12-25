// "Um dia" (Fase 17B, item 20): a lista única do que foi guardado para depois. O servidor junta os pensamentos guardados da
// Descarga e as tarefas guardadas no "Encerrar o dia", no recomeço ou na volta de uma ausência.
import { computed, ref } from 'vue';
import { useApi } from '~/composables/api/useApi';
import { apiErrorMessage } from '~/composables/api/http';
import { notify } from '~/composables/ui/useNotice';
import { commitAll, offerUndo } from '~/composables/ui/useUndo';
import { useBrainDump } from '~/composables/useBrainDump';
import { archivedProjectIds } from '~/features/tasks/composables/kanbanRules';
import { useProjectStore } from '~/stores/project';
import { useTaskStore } from '~/stores/task';

export interface SomedayItem {
  id: string;
  kind: 'thought' | 'task';
  name: string;
  projectId: string | null;
  /** Dia (AAAA-MM-DD) em que foi guardado. */
  since: string | null;
}

const items = ref<SomedayItem[]>([]);
const loading = ref(false);
const failed = ref(false);
const busy = ref<string | null>(null);
/** Apagados na tela e ainda no prazo do "Desfazer". */
const leaving = ref<string[]>([]);

/** Volta ao estado de antes de abrir (usado nos testes). */
export function resetSomeday() {
  items.value = [];
  loading.value = false;
  failed.value = false;
  busy.value = null;
  leaving.value = [];
}

export function useSomeday() {
  const taskStore = useTaskStore();
  const projectStore = useProjectStore();
  const brainDump = useBrainDump();

  async function load() {
    // o que ainda esperava o "Desfazer" é apagado antes, senão voltaria à lista
    await commitAll();
    loading.value = true;
    failed.value = false;
    const { data, error } = await useApi('/someday').get();
    loading.value = false;
    const list = (data as { items?: SomedayItem[] } | null)?.items;
    if (error || !Array.isArray(list)) failed.value = true;
    else items.value = list;
  }

  const drop = (id: string) => (items.value = items.value.filter((item) => item.id !== id));

  /** A tarefa volta ao mural; o pensamento volta para a Entrada da Descarga. */
  async function bringBack(item: SomedayItem): Promise<void> {
    busy.value = item.id;
    const isTask = item.kind === 'task';
    const path = isTask ? `/task-archive/${item.id}/restore` : `/someday/thoughts/${item.id}/return`;
    const { error } = await useApi(path).post({});
    busy.value = null;
    if (error) {
      notify(apiErrorMessage(error, 'Não foi possível trazer de volta agora.'), 'error');
      // pode ter voltado por outro aparelho
      void load();
      return;
    }
    drop(item.id);
    if (!isTask) {
      void brainDump.refresh();
      notify(`“${item.name}” voltou para a Entrada da Descarga.`, 'success');
      return;
    }
    void taskStore.loadTasks(true);
    const closed =
      item.projectId && archivedProjectIds(projectStore.projects as any[]).has(item.projectId);
    notify(
      closed
        ? `“${item.name}” voltou, mas o projeto dela está arquivado: ela aparece quando ele for reaberto.`
        : `“${item.name}” voltou ao mural.`,
      closed ? 'info' : 'success',
    );
  }

  /** Sai da lista já; só é apagado quando o prazo do "Desfazer" acaba. A tarefa ainda passa 30 dias na lixeira. */
  function discard(item: SomedayItem) {
    if (leaving.value.includes(item.id)) return;
    leaving.value = [...leaving.value, item.id];
    const keep = () => (leaving.value = leaving.value.filter((id) => id !== item.id));
    offerUndo({
      text: `“${item.name}” foi apagado de “Um dia”.`,
      undo: keep,
      commit: async () => {
        const gone =
          item.kind === 'task'
            ? await taskStore.deleteTask(item.id)
            : await brainDump.removeThought(item.id);
        if (gone) drop(item.id);
        else notify(`Não foi possível apagar “${item.name}”.`, 'error');
        keep();
      },
    });
  }

  const shown = computed(() => items.value.filter((item) => !leaving.value.includes(item.id)));
  return { items: shown, loading, failed, busy, load, bringBack, discard };
}
