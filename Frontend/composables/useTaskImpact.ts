// O que uma tarefa excluída ou adiada afeta "rio abaixo" (Fase 2, requisito 12): a pergunta antes de excluir e o aviso
// ao adiar. O servidor percorre as dependências (`GET /tasks/:id/impact`).
import { useApi } from '~/composables/api/useApi';
import { askConfirm } from '~/composables/ui/useConfirm';
import { notify } from '~/composables/ui/useNotice';
import { deadlineDay } from '~/composables/utils/dayKeys';

export interface ImpactedTask {
  id: string;
  name: string;
  deadline: string | null;
  direct: boolean;
}

export interface TaskImpact {
  taskId: string;
  dependents: ImpactedTask[];
  subtasks: Array<{ id: string; name: string }>;
}

const MAX_NAMES = 4;
/** Adiar em lote (enviar o dia para amanhã) rende um aviso só. */
const BATCH_MS = 300;

async function fetchImpact(taskId: string): Promise<TaskImpact | null> {
  const { data, error } = await useApi(`/tasks/${encodeURIComponent(taskId)}/impact`).get();
  return !error && Array.isArray(data?.dependents) ? (data as TaskImpact) : null;
}

const shortDay = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}`;

function listNames(names: string[]): string {
  const shown = names.slice(0, MAX_NAMES).map((name) => `“${name}”`);
  const hidden = names.length - shown.length;
  if (hidden > 0) shown.push(`mais ${hidden}`);
  return shown.length > 1 ? `${shown.slice(0, -1).join(', ')} e ${shown.at(-1)}` : (shown[0] ?? '');
}

/** Pergunta antes de excluir, dizendo quem depende da tarefa. */
export async function confirmTaskDeletion(
  taskId: string,
  name?: string,
  note?: string,
): Promise<boolean> {
  const impact = await fetchImpact(taskId);
  const lines = [
    `${name ? `“${name}”` : 'Esta missão'} vai para a lixeira. Dá para restaurar por 30 dias.`,
  ];
  if (note) lines.push(note);

  if (!impact) {
    lines.push('Não foi possível verificar se outras missões dependem dela.');
  } else {
    const { dependents, subtasks } = impact;
    if (dependents.length) {
      const names = listNames(dependents.map((task) => task.name));
      lines.push(
        dependents.length === 1
          ? `1 missão depende dela e perde esse vínculo: ${names}.`
          : `${dependents.length} missões dependem dela, direta ou indiretamente: ${names}.`,
      );
    }
    if (subtasks.length) {
      const names = listNames(subtasks.map((task) => task.name));
      lines.push(
        subtasks.length === 1
          ? `1 subtarefa fica sem a missão principal: ${names}.`
          : `${subtasks.length} subtarefas ficam sem a missão principal: ${names}.`,
      );
    }
  }

  return askConfirm({
    title: 'Excluir missão?',
    message: lines.join('\n\n'),
    confirmText: 'Excluir',
    danger: true,
  });
}

interface Postponed {
  id: string;
  name: string;
  deadline: unknown;
}

let queue = new Map<string, Postponed>();
let timer: ReturnType<typeof setTimeout> | null = null;

/** Avisa, sem bloquear, quais missões esperam pelas que foram adiadas. */
export function announcePostponed(task: Postponed) {
  queue.set(task.id, task);
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => void flushPostponed(), BATCH_MS);
}

async function flushPostponed() {
  const moved = queue;
  queue = new Map();
  timer = null;

  const waiting = new Map<string, string>();
  await Promise.all(
    [...moved.values()].map(async (task) => {
      const newDay = deadlineDay(task.deadline);
      for (const dependent of (await fetchImpact(task.id))?.dependents ?? []) {
        if (moved.has(dependent.id)) continue; // foi adiada junto
        const day = deadlineDay(dependent.deadline);
        const early = day && newDay && day < newDay;
        const label = early
          ? `“${dependent.name}” (vence antes, ${shortDay(day)})`
          : `“${dependent.name}”`;
        if (early || !waiting.has(dependent.id)) waiting.set(dependent.id, label);
      }
    }),
  );
  if (!waiting.size) return;

  // as que vencem antes da missão adiada vêm primeiro: são as que pedem ação
  const labels = [...waiting.values()].sort(
    (a, b) => Number(b.includes('(vence antes')) - Number(a.includes('(vence antes')),
  );
  const shown = labels.slice(0, MAX_NAMES);
  if (labels.length > shown.length) shown.push(`mais ${labels.length - shown.length}`);
  const subject =
    moved.size === 1
      ? `“${[...moved.values()][0]!.name}” foi adiada`
      : `${moved.size} missões foram adiadas`;
  const verb = waiting.size === 1 ? 'e 1 missão espera' : `e ${waiting.size} missões esperam`;
  notify(`${subject} ${verb} por ${moved.size === 1 ? 'ela' : 'elas'}: ${shown.join(', ')}.`, 'info');
}
