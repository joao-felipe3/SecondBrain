// "Planejado × feito": os blocos de foco que de fato aconteceram no dia. Regras puras sobre as sessões do servidor.
import { dayToDate, type DayKey } from '~/composables/utils/dayKeys';

export interface DoneBlock {
  taskId: string | null;
  /** Minuto do dia em que começou, no relógio de quem usa. */
  start: number;
  minutes: number;
}

/** `tracked`: trabalho sem cronômetro que a pessoa confirmou (Fase 15A). */
const WORK_KINDS = new Set(['focus', 'sprint', 'maker', 'tracked']);

/** O intervalo do dia local, para pedir só as sessões dele. */
export function dayRange(day: DayKey): { from: string; to: string } {
  const start = dayToDate(day);
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setHours(23, 59, 59, 999);
  return { from: start.toISOString(), to: end.toISOString() };
}

interface ServerSession {
  kind: string;
  actualSeconds: number;
  startedAt?: string;
  taskId?: string | null;
}

/** Só trabalho (pausa não conta) e com pelo menos um minuto; seguidos da mesma tarefa viram um bloco só. */
export function doneBlocks(sessions: unknown): DoneBlock[] {
  if (!Array.isArray(sessions)) return [];
  const blocks = (sessions as ServerSession[])
    .flatMap((s) => {
      if (!WORK_KINDS.has(s?.kind) || !(s.actualSeconds >= 60) || !s.startedAt) return [];
      const at = new Date(s.startedAt);
      return {
        taskId: s.taskId ? String(s.taskId) : null,
        start: at.getHours() * 60 + at.getMinutes(),
        minutes: Math.round(s.actualSeconds / 60),
      };
    })
    .sort((a, b) => a.start - b.start);
  const merged: DoneBlock[] = [];
  for (const block of blocks) {
    const last = merged[merged.length - 1];
    // até 20 min de intervalo (pausas curtas e longas) ainda é a mesma sentada
    if (last && last.taskId === block.taskId && block.start - (last.start + last.minutes) <= 20) {
      last.minutes += block.minutes;
    } else merged.push({ ...block });
  }
  return merged;
}

export const doneMinutes = (blocks: DoneBlock[]): number =>
  blocks.reduce((sum, block) => sum + block.minutes, 0);

/**
 * Em que entrada da agenda cada bloco aparece: a última que começou antes dele (ou a primeira, para quem trabalhou
 * antes de o dia da rotina começar). `starts` em ordem crescente.
 */
export function doneByEntry(starts: number[], blocks: DoneBlock[]): DoneBlock[][] {
  const out: DoneBlock[][] = starts.map(() => []);
  for (const block of blocks) {
    let at = 0;
    while (at + 1 < starts.length && starts[at + 1]! <= block.start) at += 1;
    out[at]?.push(block);
  }
  return out;
}
