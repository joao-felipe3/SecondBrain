// Quais tarefas mostram a ajuda para começar (Fase 15B, item 18). O mural lê todas de uma vez, e a folha, a aba e a
// linha do celular usam o mesmo estado.
import { ref } from 'vue';
import { useApi } from '~/composables/api/useApi';
import { useSettings } from '~/composables/useSettings';
import { isSuggestionOn } from '~/composables/utils/suggestions';
import {
  isStuck,
  taskKeyOf,
  type StartHelpItem,
  type StartHelpView,
} from '~/features/mirror/utils/startHelp';

const views = ref<Record<string, StartHelpView>>({});
/** A folha em que a pessoa tocou no botão: ela abre já na aba "Começar". */
let requested: string | null = null;
let turn = 0;

export function useStartHelps() {
  const { effective } = useSettings();

  async function load(tasks: any[]) {
    const mine = ++turn;
    if (!tasks.some(isStuck)) {
      views.value = {};
      return;
    }
    const { data, error } = await useApi('/mirror/start-help').get<StartHelpItem[]>();
    // uma escolha feita enquanto a leitura vinha é mais nova do que ela
    if (mine !== turn || error || !Array.isArray(data)) return;
    views.value = Object.fromEntries(data.map(({ taskId, ...view }) => [taskId, view]));
  }

  /** A ajuda desta tarefa, ou `null` se não há o que mostrar ou a pessoa desligou esta sugestão. */
  function helpOf(task: any): StartHelpView | null {
    if (!isSuggestionOn(effective.value, 'start-help')) return null;
    const view = views.value[taskKeyOf(task)];
    return view && view.status !== 'hidden' && !task?.isConcluded ? view : null;
  }

  function set(taskId: string, view: StartHelpView) {
    turn++;
    views.value = { ...views.value, [taskId]: view };
  }

  const request = (task: any) => {
    requested = taskKeyOf(task);
  };
  const takeRequest = (task: any): boolean => {
    const mine = requested !== null && requested === taskKeyOf(task);
    requested = null;
    return mine;
  };

  return { load, helpOf, set, request, takeRequest };
}
