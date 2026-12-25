// Os registros com vencimento (Fase 17B, item 9) e a janela deles, que abre do calendário, do aviso e da revisão da semana.
import { computed, ref, shallowRef } from 'vue';
import { apiErrorMessage, apiRequest } from '~/composables/api/http';
import { onLiveView } from '~/composables/live/useLiveUpdates';
import { notify } from '~/composables/ui/useNotice';
import { offerUndo } from '~/composables/ui/useUndo';
import { todayKey } from '~/composables/utils/dayKeys';
import { fullDay, type DueDraft, type DueItem } from '~/composables/utils/dueItems';

const stored = shallowRef<DueItem[]>([]);
const failed = ref(false);
const known = ref(false);
const busy = ref(false);
/** Apagados na tela e ainda no prazo do "Desfazer". */
const leaving = ref<string[]>([]);
let loaded: Promise<void> | null = null;

const isOpen = ref(false);
/** O registro que a janela destaca ao abrir. */
const focusId = ref<string | null>(null);

export function openDueItems(id?: string) {
  focusId.value = typeof id === 'string' ? id : null;
  isOpen.value = true;
}

/** Volta ao estado de antes de carregar (usado nos testes). */
export function resetDueItems() {
  stored.value = [];
  failed.value = false;
  known.value = false;
  busy.value = false;
  leaving.value = [];
  loaded = null;
  isOpen.value = false;
  focusId.value = null;
}

async function load(): Promise<void> {
  const data = await apiRequest<unknown>('/due-items').catch(() => null);
  failed.value = !Array.isArray(data);
  if (Array.isArray(data)) {
    stored.value = data as DueItem[];
    known.value = true;
  } else loaded = null;
}

/** Faz o pedido e traz a lista de novo. Devolve o erro para a tela, ou o que o servidor respondeu. */
async function send(
  path: string,
  method: 'POST' | 'PUT' | 'DELETE',
  body?: object,
): Promise<{ problem: string | null; item?: DueItem }> {
  busy.value = true;
  try {
    const item = await apiRequest<DueItem>(path, { method, body });
    await load();
    return { problem: null, item };
  } catch (error) {
    return { problem: apiErrorMessage(error, 'Não foi possível guardar agora. Tente de novo.') };
  } finally {
    busy.value = false;
  }
}

const items = computed(() => stored.value.filter(({ id }) => !leaving.value.includes(id)));
const ensure = () => (loaded ??= load());

/** Devolve o erro para o formulário mostrar, ou `null` quando deu certo. */
async function save({ id, ...fields }: DueDraft): Promise<string | null> {
  const { problem } = id
    ? await send(`/due-items/${id}`, 'PUT', fields)
    : await send('/due-items', 'POST', fields);
  return problem;
}

/** Pago, renovado ou resolvido: o servidor diz qual é o próximo vencimento. */
async function done(item: DueItem): Promise<void> {
  const { problem, item: after } = await send(`/due-items/${item.id}/done`, 'POST', {
    today: todayKey(),
  });
  if (problem) return void notify(problem, 'error');
  const next = after && !after.closed ? ` Próximo: ${fullDay(after.dueOn)}.` : '';
  offerUndo({
    text: `“${item.name}” resolvido.${next}`,
    undo: async () => {
      const back = await send(`/due-items/${item.id}/undo-done`, 'POST');
      if (back.problem) notify(back.problem, 'error');
    },
  });
}

/** Some da lista já; só é apagado quando o prazo do "Desfazer" acaba. */
function remove(item: DueItem) {
  if (leaving.value.includes(item.id)) return;
  leaving.value = [...leaving.value, item.id];
  const keep = () => (leaving.value = leaving.value.filter((id) => id !== item.id));
  offerUndo({
    text: `“${item.name}” foi apagado.`,
    undo: keep,
    commit: async () => {
      const { problem } = await send(`/due-items/${item.id}`, 'DELETE');
      keep();
      if (problem) notify(problem, 'error');
    },
  });
}

export const useDueItems = () => ({
  items,
  known,
  failed,
  busy,
  isOpen,
  focusId,
  ensure,
  save,
  done,
  remove,
});

/** Outra aba ou aparelho mudou a lista. */
onLiveView('due-items', () => {
  if (loaded) void load();
});
