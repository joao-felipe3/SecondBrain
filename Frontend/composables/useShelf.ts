// A estante do "Encerrar o dia" (parking lot): o que foi guardado sem aviso. A revisão semanal lista e devolve.
import { ref } from 'vue';
import { useApi } from '~/composables/api/useApi';
import { getUserId } from '~/composables/utils/userId';
import { todayKey } from '~/composables/utils/quickAddParser';

export interface ShelfItem {
  id: string;
  name: string;
  kind: 'quest' | 'upkeep';
  minutes: number;
  /** Dia (AAAA-MM-DD) em que foi para a estante. */
  shelvedDay: string | null;
}

export function useShelf() {
  const items = ref<ShelfItem[]>([]);
  const loading = ref(false);
  const failed = ref(false);

  async function load() {
    loading.value = true;
    failed.value = false;
    const { data, error } = await useApi(`/closing/${getUserId()}/shelf`).get();
    loading.value = false;
    if (error || !Array.isArray(data)) {
      failed.value = true;
      return;
    }
    items.value = data as ShelfItem[];
  }

  const drop = (id: string) => (items.value = items.value.filter((item) => item.id !== id));

  /** Traz a tarefa de volta ao jogo, como estava. */
  async function bringBack(id: string): Promise<boolean> {
    const { error } = await useApi(`/closing/${getUserId()}/shelf/${id}/return`).post({});
    if (error) return false;
    drop(id);
    return true;
  }

  /** Decide arquivar o que ficou guardado. */
  async function archive(id: string): Promise<boolean> {
    const { error } = await useApi(`/closing/${getUserId()}/shelf/${id}/archive`).post({
      day: todayKey(),
    });
    if (error) return false;
    drop(id);
    return true;
  }

  return { items, loading, failed, load, bringBack, archive };
}
