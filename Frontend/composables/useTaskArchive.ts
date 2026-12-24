// Arquivadas e lixeira (Fase 17, item 43): o que saiu do mural e ainda dá para trazer de volta.
import { ref } from 'vue';
import { useApi } from '~/composables/api/useApi';
import { apiErrorMessage } from '~/composables/api/http';

interface ArchiveItem {
  id: string;
  name: string;
  kind: 'quest' | 'upkeep';
  projectId: string | null;
}
export interface ArchivedTask extends ArchiveItem {
  /** Dia (AAAA-MM-DD) em que foi arquivada. */
  since: string | null;
}
export interface TrashedTask extends ArchiveItem {
  /** Dias até sumir de vez. */
  daysLeft: number;
}

const isOpen = ref(false);
export const openTaskArchive = () => {
  isOpen.value = true;
};

export function useTaskArchive() {
  const archived = ref<ArchivedTask[]>([]);
  const trashed = ref<TrashedTask[]>([]);
  const loading = ref(false);
  const failed = ref(false);

  async function load() {
    loading.value = true;
    failed.value = false;
    const { data, error } = await useApi('/task-archive').get();
    loading.value = false;
    const view = data as { archived?: ArchivedTask[]; trashed?: TrashedTask[] } | null;
    if (error || !Array.isArray(view?.archived) || !Array.isArray(view?.trashed)) {
      failed.value = true;
      return;
    }
    archived.value = view.archived;
    trashed.value = view.trashed;
  }

  /** Devolve o motivo quando não deu, ou `null` quando a tarefa voltou. */
  async function restore(id: string): Promise<string | null> {
    const { error } = await useApi(`/task-archive/${id}/restore`).post({});
    if (error) return apiErrorMessage(error, 'Não foi possível restaurar agora.');
    archived.value = archived.value.filter((item) => item.id !== id);
    trashed.value = trashed.value.filter((item) => item.id !== id);
    return null;
  }

  return { isOpen, archived, trashed, loading, failed, load, restore };
}
