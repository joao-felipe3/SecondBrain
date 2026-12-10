// Painel de uma âncora: um só para a sala (a linha do tempo e o celular abrem o mesmo). Prender, soltar e passar a
// pilha para a âncora substituta sobem `version`, para o /day reler as âncoras.
import { ref } from 'vue';
import { useApi } from '~/composables/api/useApi';
import { getUserId } from '~/composables/utils/userId';
import type { AnchorDayItem } from '~/features/day/composables/useDay';

const blockId = ref<string | null>(null);
const busy = ref(false);
const message = ref('');
const version = ref(0);

function show(id: string) {
  blockId.value = id;
  message.value = '';
}

function dismiss() {
  blockId.value = null;
  message.value = '';
}

const post = (taskId: string, anchorId: string, day: string) =>
  useApi(`/anchors/${getUserId()}/attach`).post({ taskId, blockId: anchorId, day });

async function run(request: () => Promise<{ error: { message?: string } | null }>, fallback: string) {
  busy.value = true;
  message.value = '';
  const { error } = await request();
  busy.value = false;
  if (error) {
    message.value = error.message || fallback;
    return false;
  }
  version.value += 1;
  return true;
}

const attach = (taskId: string, anchorId: string, day: string) =>
  run(() => post(taskId, anchorId, day), 'Não foi possível prender a tarefa.');

const detach = (taskId: string) =>
  run(
    () => useApi(`/anchors/${getUserId()}/attach/${taskId}`).remove(),
    'Não foi possível soltar a tarefa.',
  );

/** Passa as tarefas abertas para a substituta sugerida. Só por pedido: nada se move sozinho. */
async function moveToSubstitute(anchor: AnchorDayItem, day: string): Promise<boolean> {
  const target = anchor.substitute;
  if (!target) return false;
  let ok = true;
  for (const task of anchor.stack.filter((t) => !t.concluded)) {
    // a pilha da substituta tem limite: o que não couber fica onde está, com o motivo na tela
    ok = (await attach(task.id, target.blockId, day)) && ok;
    if (!ok) break;
  }
  if (ok) show(target.blockId);
  return ok;
}

export function useAnchorPanel() {
  return { blockId, busy, message, version, show, dismiss, attach, detach, moveToSubstitute };
}
