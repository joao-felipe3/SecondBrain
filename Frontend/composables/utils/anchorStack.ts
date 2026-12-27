// Pilha de tarefas das âncoras (Fase 9): o que está bloqueado, o que se pode prender e qual é a primeira Quest depois
// do evento. Funções puras.
import { canEnter } from '~/composables/utils/dayMoves';
import type { DayChip, DayWindow } from '~/composables/utils/dayAllocation';
import type { AnchorDayItem } from '~/features/day/composables/useDay';

export const ANCHOR_STACK_MAX = 3;

export const ANCHOR_STATUS_LABEL: Record<AnchorDayItem['status'], string> = {
  upcoming: 'em breve',
  due: 'agora',
  done: 'feita',
  skipped: 'pulada',
  unregistered: 'não registrada',
};

/** Antes do evento acontecer, as tarefas presas ficam bloqueadas. "Não registrada" e "pulada" liberam, sem bônus. */
export const isLockedAnchor = (anchor: AnchorDayItem): boolean =>
  anchor.status === 'upcoming' || anchor.status === 'due';

/** Já foi respondida: aconteceu ou foi pulada. */
export const isAnsweredAnchor = (anchor: AnchorDayItem): boolean =>
  anchor.status === 'done' || anchor.status === 'skipped';

/** Dá para dizer "Pulei": só refeição, e só depois de chegar a hora dela. */
export const canSkipAnchor = (anchor: AnchorDayItem): boolean =>
  anchor.kind === 'meal' && (anchor.status === 'due' || anchor.status === 'unregistered');

/** Tarefas ainda bloqueadas no dia, por id, com a âncora que as destrava. */
export function lockedTasks(anchors: AnchorDayItem[]): Record<string, { name: string; start: number }> {
  const out: Record<string, { name: string; start: number }> = {};
  for (const anchor of anchors) {
    if (!isLockedAnchor(anchor)) continue;
    for (const task of anchor.stack) {
      if (!task.concluded) out[task.id] = { name: anchor.name, start: anchor.start };
    }
  }
  return out;
}

/** Marca nas fichas do dia as que esperam uma âncora (cadeado e hora mínima para entrar numa janela). */
export function withLocks(chips: DayChip[], anchors: AnchorDayItem[]): DayChip[] {
  const locks = lockedTasks(anchors);
  const stacked = new Map(
    anchors.flatMap((a) => a.stack.map((task) => [task.id, { name: a.name, start: a.start }] as const)),
  );
  return chips.map((chip) => {
    const anchor = stacked.get(chip.id);
    const lock = locks[chip.id];
    return {
      ...chip,
      ...(anchor && { stackedTo: anchor.name, stackedAt: anchor.start }),
      ...(lock && { lockedBy: lock.name, notBefore: lock.start }),
    };
  });
}

/** Quests abertas presas a alguma âncora do dia: entram no dia mesmo que o plano não as tenha escolhido. */
export const stackedQuests = (anchors: AnchorDayItem[]) =>
  anchors.flatMap((a) => a.stack.filter((task) => !task.concluded && task.kind !== 'upkeep'));

export interface QuestSuggestion {
  id: string;
  name: string;
  /** Veio da pilha da âncora (senão, do plano do dia). */
  stacked: boolean;
}

/**
 * Candidatas a "primeira Quest" depois da âncora, na ordem: as Quests abertas da pilha e depois as do plano (já em
 * ordem de pontuação) que cabem na primeira janela livre que vem depois. "Trocar" anda nesta lista.
 */
export function firstQuestCandidates(
  anchor: AnchorDayItem,
  chips: DayChip[],
  windows: DayWindow[],
): QuestSuggestion[] {
  const stacked = anchor.stack
    .filter((task) => !task.concluded && task.kind !== 'upkeep')
    .map((task) => ({ id: task.id, name: task.name, stacked: true }));
  const taken = new Set(anchor.stack.map((task) => task.id));
  const next = windows.find((w) => w.start >= anchor.start);
  const fits = (chip: DayChip) => next !== undefined && canEnter(next, chip);
  const planned = chips
    .filter((chip) => !taken.has(chip.id) && !chip.lockedBy && fits(chip))
    .map((chip) => ({ id: chip.id, name: chip.name, stacked: false }));
  return [...stacked, ...planned];
}
