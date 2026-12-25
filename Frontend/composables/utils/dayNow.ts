// A visão "agora" da tela do dia: dada a hora, diz uma coisa só — o que fazer neste momento. Regras puras, sem rede.
import {
  roomOf,
  type DayWindow,
  type DayChip,
  type Assignments,
} from '~/composables/utils/dayAllocation';

export interface NowBlock {
  name: string;
  start: number;
  end: number;
}

export interface NowState {
  /** `free`: dentro de uma janela livre; `busy`: dentro de um bloco da rotina; `over`: não há mais janela hoje. */
  phase: 'free' | 'busy' | 'over';
  block: NowBlock | null;
  /** Minutos livres que restam (na janela atual, ou na próxima quando se está ocupado). */
  minutesLeft: number;
  window: DayWindow | null;
  /** Fichas possíveis, em ordem: a primeira é a sugestão, as outras são o "Trocar". */
  quests: DayChip[];
  next: NowBlock | null;
}

export function nowState(
  minute: number,
  windows: DayWindow[],
  fixed: NowBlock[],
  chips: DayChip[],
  placed: Assignments,
): NowState {
  const block = fixed.find((b) => b.start <= minute && minute < b.end) ?? null;
  const index = windows.findIndex((w) => minute < w.end);
  // ocupado: aponta para a próxima janela em que dá para trabalhar, pulando as brechas curtas
  const later = block ? windows.filter((w) => w.start >= block.end) : [];
  const window = block
    ? (later.find((w) => w.fit === 'maker') ?? later[0] ?? null)
    : (windows[index] ?? null);
  const next = fixed.find((b) => b.start > minute) ?? null;
  if (!window) return { phase: 'over', block, minutesLeft: 0, window: null, quests: [], next };

  const minutesLeft = window.end - Math.max(minute, window.start);
  const at = windows.indexOf(window);
  // só o que está livre nessa hora: o que foi posto nesta janela, o preparo das âncoras, o que cabe e o resto
  const open = chips.filter((c) => c.notBefore === undefined || c.notBefore <= window.start);
  const rank = (c: DayChip) => {
    if (placed[c.id] === at) return 0;
    const prepared = c.stackedAt !== undefined && c.stackedAt <= window.start;
    if (c.minutes <= roomOf(minutesLeft)) return prepared ? 1 : 2;
    return prepared ? 3 : 4;
  };
  // empate: vale a ordem que o usuário deu dentro da janela
  const order = Object.keys(placed);
  const quests = [...open].sort(
    (a, b) => rank(a) - rank(b) || (rank(a) === 0 ? order.indexOf(a.id) - order.indexOf(b.id) : 0),
  );
  const free = !block && minute >= window.start;
  return { phase: free ? 'free' : 'busy', block, minutesLeft, window, quests, next };
}
