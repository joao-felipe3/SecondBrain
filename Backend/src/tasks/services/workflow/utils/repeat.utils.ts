import { BadRequestException } from '@nestjs/common';
import { compact } from '../../../../shared/persistence/plain';
import type { TaskDraft, TaskRecord, TaskReminder, TaskRepeat } from '../../../domain/task.types';
import { addMonths, toDateKey, todayDateKey } from './recurring-dates.utils';

/**
 * Repetição comum: ao concluir, nasce uma cópia com a data nova. Não é hábito (`recurringRule`): não tem sequência,
 * aderência, "Pular" nem lembrete próprio.
 */

const MAX_DAYS = 3650;
const DAY_MS = 86_400_000;

const isLeapDay = (date: Date): boolean => date.getUTCMonth() === 1 && date.getUTCDate() === 29;

/** Confere a regra e, na anual, guarda a data dela: adiar uma vez não muda a data dos próximos anos. */
export function anchorRepeat(repeat: TaskRepeat, deadline?: Date | null): TaskRepeat {
  if (repeat.mode === 'after-done') {
    const days = Number(repeat.days);
    if (!Number.isInteger(days) || days < 1 || days > MAX_DAYS) {
      throw new BadRequestException(`Diga em quantos dias a tarefa volta, de 1 a ${MAX_DAYS}.`);
    }
    return compact({ mode: 'after-done', days, previousId: repeat.previousId });
  }
  const date = repeat.date ?? deadline;
  if (!date) return compact({ mode: 'yearly', previousId: repeat.previousId });
  const day = new Date(date);
  return compact({
    mode: 'yearly',
    date: day,
    leapDay: repeat.leapDay || isLeapDay(day) || undefined,
    previousId: repeat.previousId,
  });
}

/**
 * A regra depois de uma edição. Só a edição da própria repetição move a data anual (a ficha manda as duas juntas);
 * mudar apenas o prazo é adiar esta vez.
 */
export function editedRepeat(
  before: Pick<TaskRecord, 'repeat' | 'deadline'>,
  patch: { repeat?: TaskRepeat | null; deadline?: Date | null },
): TaskRepeat | null | undefined {
  const deadline = patch.deadline === undefined ? before.deadline : patch.deadline;
  if (patch.repeat === null) return null;
  const current = before.repeat;
  if (!patch.repeat) {
    const firstDate = current?.mode === 'yearly' && !current.date && deadline;
    return firstDate ? anchorRepeat(current, deadline) : undefined;
  }
  const previousId = current?.previousId;
  const sameDay =
    deadline && before.deadline
      ? toDateKey(new Date(deadline)) === toDateKey(before.deadline)
      : !deadline && !before.deadline;
  const keepsDate = patch.repeat.mode === 'yearly' && current?.mode === 'yearly' && sameDay;
  return anchorRepeat(
    {
      mode: patch.repeat.mode,
      days: patch.repeat.days,
      previousId,
      ...(keepsDate ? { date: current.date, leapDay: current.leapDay } : {}),
    },
    deadline,
  );
}

const noon = (date: Date, plusDays = 0): Date =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + plusDays, 12);

/** O prazo da próxima. A anual nunca nasce no passado: os anos perdidos são pulados. */
export function nextRepeatDate(
  task: Pick<TaskRecord, 'deadline'> & { repeat: TaskRepeat },
  now: Date,
): Date {
  const { repeat } = task;
  if (repeat.mode === 'after-done') return noon(now, repeat.days);
  const base = new Date(repeat.date ?? task.deadline ?? noon(now));
  const day = repeat.leapDay ? 29 : base.getUTCDate();
  const todayKey = todayDateKey(now);
  for (let years = 1; ; years++) {
    const next = addMonths(base, 12 * years, day);
    if (toDateKey(next) >= todayKey) return next;
  }
}

/** O lembrete da próxima: na mesma hora e à mesma distância do prazo. Sem prazo, não há de onde contar. */
function nextReminder(task: TaskRecord, deadline: Date): { reminder?: TaskReminder } {
  const chosen = task.reminder?.chosenAt ?? task.reminder?.at;
  if (!chosen || !task.deadline) return {};
  const days = Math.round((deadline.getTime() - task.deadline.getTime()) / DAY_MS);
  return { reminder: { at: new Date(chosen.getTime() + days * DAY_MS) } };
}

/**
 * A próxima, com o conteúdo da concluída e tudo por fazer. Onda, pacote e marco ficam para trás: eram do plano em que
 * a primeira nasceu, e a cópia deixaria a onda sempre aberta.
 */
export function nextRepeatDraft(task: TaskRecord & { repeat: TaskRepeat }, now: Date): TaskDraft {
  const deadline = nextRepeatDate(task, now);
  return {
    userId: task.userId,
    name: task.name,
    description: task.description,
    definitionOfDone: task.definitionOfDone,
    successCriteria: task.successCriteria,
    checklist: task.checklist?.map((step) =>
      typeof step === 'string' ? step : { item: step.item, completed: false, order: step.order },
    ),
    pomodorosPlanned: task.pomodorosPlanned,
    pertOptimisticMinutes: task.pertOptimisticMinutes,
    pertMostLikelyMinutes: task.pertMostLikelyMinutes,
    pertPessimisticMinutes: task.pertPessimisticMinutes,
    pertExpectedMinutes: task.pertExpectedMinutes,
    pertVariance: task.pertVariance,
    priority: task.priority,
    difficult: task.difficult,
    kind: task.kind,
    pillar: task.pillar,
    workType: task.workType,
    kit: task.kit?.map((item) => ({ ...item, ready: false })),
    project: task.project,
    microTaskType: task.microTaskType,
    cognitiveMode: task.cognitiveMode,
    contextTag: task.contextTag,
    themeTag: task.themeTag,
    deadline,
    ...nextReminder(task, deadline),
    repeat:
      task.repeat.mode === 'yearly'
        ? { mode: 'yearly', date: deadline, leapDay: task.repeat.leapDay, previousId: task.id }
        : { mode: 'after-done', days: task.repeat.days, previousId: task.id },
  };
}
