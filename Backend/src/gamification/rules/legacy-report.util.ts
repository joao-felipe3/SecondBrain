// Relatório de legado (item 14) por regras, sem IA (a IA fica para a Fase 10): o que foi feito, o que ficou e quanto
// foco foi investido, mais o que o usuário escreveu.
import type { LegacyReport } from '../schemas/game-cycle.schema';

export interface LegacyInput {
  projectName: string;
  tasks: Array<{
    name?: string;
    isConcluded?: boolean;
    waveId?: string | null;
    statusUpdatedAt?: Date | string;
  }>;
  focusSeconds: number;
  focusSessions: number;
  xpEarned: number;
  /** Manter o XP do projeto (item 15). */
  keepProgress?: boolean;
  decisions?: string;
  causes?: string;
  learnings?: string;
}

const text = (value: unknown, max: number) =>
  typeof value === 'string' ? value.trim().slice(0, max) : '';

const hoursText = (minutes: number) => {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
};

export function buildLegacyReport(input: LegacyInput, maxText = 1000): LegacyReport {
  const done = input.tasks.filter((t) => t.isConcluded);
  const open = input.tasks.filter((t) => !t.isConcluded);
  const focusMinutes = Math.round(Math.max(0, input.focusSeconds) / 60);
  const waves = new Set(input.tasks.map((t) => t.waveId).filter(Boolean));
  const recentDone = [...done].sort(
    (a, b) => new Date(b.statusUpdatedAt ?? 0).getTime() - new Date(a.statusUpdatedAt ?? 0).getTime(),
  );

  const summary: string[] = [];
  if (!input.tasks.length) summary.push('O projeto não chegou a ter tarefas.');
  else {
    summary.push(
      `${done.length} de ${input.tasks.length} ${input.tasks.length === 1 ? 'tarefa concluída' : 'tarefas concluídas'}.`,
    );
    if (open.length)
      summary.push(`${open.length} ${open.length === 1 ? 'ficou' : 'ficaram'} em aberto.`);
  }
  if (focusMinutes > 0) {
    summary.push(
      `${hoursText(focusMinutes)} de foco em ${input.focusSessions} ${input.focusSessions === 1 ? 'sessão' : 'sessões'}.`,
    );
  }
  if (waves.size)
    summary.push(`${waves.size} ${waves.size === 1 ? 'onda trabalhada' : 'ondas trabalhadas'}.`);
  if (input.xpEarned > 0) {
    summary.push(
      input.keepProgress === false
        ? `${input.xpEarned} XP ganhos com ele saem do total, como você escolheu.`
        : `${input.xpEarned} XP ganhos com ele: nada disso se perde.`,
    );
  }

  return {
    projectName: input.projectName,
    tasksTotal: input.tasks.length,
    tasksDone: done.length,
    tasksOpen: open.length,
    doneSample: recentDone.slice(0, 10).map((t) => String(t.name ?? '')),
    focusMinutes,
    focusSessions: input.focusSessions,
    wavesTouched: waves.size,
    xpEarned: Math.max(0, Math.round(input.xpEarned)),
    summary,
    decisions: text(input.decisions, maxText),
    causes: text(input.causes, maxText),
    learnings: text(input.learnings, maxText),
  };
}
