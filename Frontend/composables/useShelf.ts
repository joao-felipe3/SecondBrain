// A estante do "Encerrar o dia" (parking lot): o que foi guardado sem aviso. A revisão semanal lista e devolve.
import { ref } from 'vue';
import { useApi } from '~/composables/api/useApi';
import { getUserId } from '~/composables/utils/userId';
import { todayKey } from '~/composables/utils/dayKeys';
import { notify } from '~/composables/ui/useNotice';
import { commitAll, offerUndo } from '~/composables/ui/useUndo';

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
    // o que ainda esperava o "Desfazer" é arquivado antes, senão voltaria à lista
    await commitAll();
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

  /** Decide arquivar o que ficou guardado. Só é arquivado quando o prazo do "Desfazer" acaba. */
  function archive(item: ShelfItem) {
    const place = items.value.indexOf(item);
    const day = todayKey();
    const putBack = () => {
      if (!items.value.some((other) => other.id === item.id)) items.value.splice(place, 0, item);
    };
    drop(item.id);
    offerUndo({
      text: `“${item.name}” foi arquivada.`,
      undo: putBack,
      commit: async () => {
        const path = `/closing/${getUserId()}/shelf/${item.id}/archive`;
        const { error } = await useApi(path).post({ day }, { keepalive: true });
        if (!error) return;
        putBack();
        notify(`Não foi possível arquivar “${item.name}”.`, 'error');
      },
    });
  }

  return { items, loading, failed, load, bringBack, archive };
}
