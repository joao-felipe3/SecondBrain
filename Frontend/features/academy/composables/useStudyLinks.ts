// Quais tarefas têm módulo na Academia (Fase 18, item 30), para a tarefa abrir direto o estudo dele.
import { ref } from 'vue';
import { useApi } from '~/composables/api';
import type { MaybeTask } from '~/models/Task';

interface StudyTaskLink {
  trackId: string;
  moduleId: string;
  taskId: string | null;
  packageId: string | null;
}

const FRESH_MS = 60_000;
const links = ref<StudyTaskLink[]>([]);
let askedAt = 0;

/** Sem resposta, as tarefas só ficam sem o botão. */
export async function refreshStudyLinks(): Promise<void> {
  askedAt = Date.now();
  const { data } = await useApi('/academy/task-links').get();
  if (Array.isArray(data)) links.value = data as StudyTaskLink[];
}

/** Abre a Academia já no Modo de Estudo deste módulo. */
export const studyRoute = (trackId: string, moduleId: string) =>
  `/academy?${new URLSearchParams({ trilha: trackId, modulo: moduleId })}`;

/** Onde se estuda esta tarefa, ou nada. A ligação com a tarefa vale mais que a do pacote dela. */
export function studyPathOf(task: MaybeTask): string | null {
  const id = String(task?._id ?? task?.id ?? '');
  if (!id) return null;
  const packageId = task?.parentWbsNodeId;
  const link =
    links.value.find(({ taskId }) => taskId === id) ??
    (packageId ? links.value.find((one) => one.packageId === String(packageId)) : undefined);
  return link ? studyRoute(link.trackId, link.moduleId) : null;
}

/** Quem mostra tarefas chama isto: uma lista inteira faz um pedido só. */
export function useStudyLinks() {
  if (Date.now() - askedAt > FRESH_MS) void refreshStudyLinks();
  return { studyPathOf };
}

export function resetStudyLinks(): void {
  links.value = [];
  askedAt = 0;
}
