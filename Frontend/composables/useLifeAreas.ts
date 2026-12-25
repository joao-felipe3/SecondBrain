// As áreas da vida da pessoa (Fase 17B, item 8), uma lista só para o app todo. Escolher uma nunca é obrigatório.
import { computed, ref, shallowRef } from 'vue';
import { apiErrorMessage, apiRequest } from '~/composables/api/http';
import { onLiveView } from '~/composables/live/useLiveUpdates';
import { notify } from '~/composables/ui/useNotice';
import { offerUndo } from '~/composables/ui/useUndo';
import { refreshNotes } from '~/composables/useNotes';
import type { LifeArea } from '~/composables/utils/lifeAreas';
import { useProjectStore } from '~/stores/project';
import { useTaskStore } from '~/stores/task';

const stored = shallowRef<LifeArea[]>([]);
/** A lista já chegou: antes disso, uma área que falta pode só não ter chegado. */
const known = ref(false);
const busy = ref(false);
/** Apagadas na tela e ainda no prazo do "Desfazer". */
const leaving = ref<string[]>([]);
let loaded: Promise<void> | null = null;

const areas = computed(() => stored.value.filter(({ id }) => !leaving.value.includes(id)));

/** Volta ao estado de antes de carregar (usado nos testes). */
export function resetLifeAreas() {
  stored.value = [];
  known.value = false;
  busy.value = false;
  leaving.value = [];
  loaded = null;
}

function show(data: unknown): boolean {
  if (!Array.isArray(data)) return false;
  stored.value = data as LifeArea[];
  known.value = true;
  return true;
}

async function load(): Promise<void> {
  const data = await apiRequest<unknown>('/life-areas').catch(() => null);
  // sem resposta, a próxima tela tenta de novo
  if (!show(data)) loaded = null;
}

export function useLifeAreas() {
  const ensure = () => (loaded ??= load());

  /** Devolve o erro para a tela mostrar, ou `null` quando deu certo. */
  async function send(path: string, method: 'POST' | 'PUT' | 'DELETE', body?: object) {
    busy.value = true;
    try {
      show(await apiRequest<unknown>(path, { method, body }));
      return null;
    } catch (error) {
      return apiErrorMessage(error, 'Não foi possível mudar as áreas agora. Tente de novo.');
    } finally {
      busy.value = false;
    }
  }

  const add = (name: string) => send('/life-areas', 'POST', { name });
  const rename = (id: string, name: string) => send(`/life-areas/${id}`, 'PUT', { name });

  /** Some da lista já; só é apagada quando o prazo do "Desfazer" acaba. Os projetos, hábitos e notas dela ficam. */
  function remove(area: LifeArea) {
    if (leaving.value.includes(area.id)) return;
    leaving.value = [...leaving.value, area.id];
    const keep = () => (leaving.value = leaving.value.filter((id) => id !== area.id));
    offerUndo({
      text: `A área “${area.name}” foi apagada. O que era dela continua, sem área.`,
      undo: keep,
      commit: async () => {
        const problem = await send(`/life-areas/${area.id}`, 'DELETE');
        keep();
        if (problem) return notify(problem, 'error');
        void useProjectStore().loadProjects(true);
        void useTaskStore().loadTasks(true);
        refreshNotes();
      },
    });
  }

  return { areas, known, busy, ensure, add, rename, remove };
}

/** Outra aba ou aparelho mudou a lista. */
onLiveView('life-areas', () => {
  if (loaded) void load();
});
