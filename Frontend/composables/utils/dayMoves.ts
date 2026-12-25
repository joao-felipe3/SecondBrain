// Mover e reorganizar missões nas janelas do dia. Regras puras: quem não cabe é empurrado para a janela seguinte, e o
// que não couber em nenhuma volta para a bandeja. A ordem dentro da janela é a ordem das chaves em `Assignments`.
import {
  MANAGER_MAX_MINUTES,
  roomOf,
  type Assignments,
  type DayChip,
  type DayWindow,
} from '~/composables/utils/dayAllocation';

/** Ids das missões de cada janela, na ordem em que serão feitas. */
export function listsOf(windows: DayWindow[], placed: Assignments): string[][] {
  const lists: string[][] = windows.map(() => []);
  for (const [id, index] of Object.entries(placed)) lists[index]?.push(id);
  return lists;
}

const toAssignments = (lists: string[][]): Assignments =>
  Object.fromEntries(lists.flatMap((ids, index) => ids.map((id) => [id, index] as const)));

/** A missão poderia estar nesta janela, mesmo vazia? (tamanho, janela curta e âncora que ainda não passou) */
export function canEnter(window: DayWindow, chip: DayChip): boolean {
  if (chip.notBefore !== undefined && window.start < chip.notBefore) return false;
  if (window.fit === 'manager' && chip.minutes > MANAGER_MAX_MINUTES) return false;
  return chip.minutes <= roomOf(window.minutes);
}

/** Arredonda para os próximos 5 minutos: ninguém começa às 13:23. */
export const nextFive = (minute: number): number => Math.ceil(minute / 5) * 5;

/**
 * O dia a partir de `from`: cada janela começa no mais tarde entre o início dela e `from`. As que já passaram ficam com
 * zero minutos, mas continuam na lista (a alocação aponta para a posição da janela).
 */
export function windowsFrom(windows: DayWindow[], from: number | null): DayWindow[] {
  if (from === null) return windows;
  return windows.map((w) => {
    const start = Math.min(w.end, Math.max(w.start, from));
    return { ...w, start, minutes: Math.min(w.minutes, w.end - start) };
  });
}

export interface MoveResult {
  assignments: Assignments;
  /** Outras missões que mudaram de janela para abrir espaço. */
  pushed: string[];
  /** As que não couberam em mais nenhuma e voltaram para a bandeja. */
  returned: string[];
}

/**
 * Coloca (ou reordena) uma missão numa janela. A escolhida fica; as do fim da fila vão para a janela seguinte.
 * Devolve `null` se a missão não pode entrar nessa janela de jeito nenhum.
 */
export function insertChip(
  windows: DayWindow[],
  chips: DayChip[],
  placed: Assignments,
  id: string,
  to: number,
  position?: number,
): MoveResult | null {
  const byId = new Map(chips.map((chip) => [chip.id, chip]));
  const moved = byId.get(id);
  const target = windows[to];
  if (!moved || !target || !canEnter(target, moved)) return null;

  const lists = listsOf(windows, placed).map((ids) => ids.filter((other) => other !== id));
  lists[to]!.splice(position ?? lists[to]!.length, 0, id);

  const minutesOf = (ids: string[]) => ids.reduce((sum, i) => sum + (byId.get(i)?.minutes ?? 0), 0);
  let carry: string[] = [];
  for (let i = to; i < windows.length; i++) {
    if (i > to) {
      if (!carry.length) break;
      const entering = carry.filter((c) => canEnter(windows[i]!, byId.get(c)!));
      carry = carry.filter((c) => !entering.includes(c));
      lists[i] = [...entering, ...lists[i]!];
    }
    const out: string[] = [];
    while (minutesOf(lists[i]!) > roomOf(windows[i]!.minutes)) {
      let last = lists[i]!.length - 1;
      if (lists[i]![last] === id) last -= 1;
      if (last < 0) break;
      out.unshift(...lists[i]!.splice(last, 1));
    }
    carry = [...out, ...carry];
  }

  const assignments = toAssignments(lists);
  const pushed = Object.keys(placed).filter(
    (other) => other !== id && other in assignments && assignments[other] !== placed[other],
  );
  return { assignments, pushed, returned: carry };
}

/**
 * "Atrasei, reorganizar": o tempo que já passou não conta mais. As missões colocadas são refeitas, na mesma ordem, no
 * que resta do dia a partir de `minute`; o que não couber volta para a bandeja.
 */
export function rescheduleFrom(
  windows: DayWindow[],
  chips: DayChip[],
  placed: Assignments,
  minute: number,
): MoveResult {
  const byId = new Map(chips.map((chip) => [chip.id, chip]));
  const left = windows.map((w) => roomOf(Math.max(0, w.end - Math.max(minute, w.start))));
  const lists: string[][] = windows.map(() => []);
  const returned: string[] = [];
  for (const id of listsOf(windows, placed).flat()) {
    const chip = byId.get(id);
    if (!chip) continue;
    const at = windows.findIndex((w, i) => chip.minutes <= left[i]! && canEnter(w, chip));
    if (at < 0) {
      returned.push(id);
      continue;
    }
    lists[at]!.push(id);
    left[at]! -= chip.minutes;
  }
  const assignments = toAssignments(lists);
  const pushed = Object.keys(assignments).filter((id) => assignments[id] !== placed[id]);
  return { assignments, pushed, returned };
}
