// O dia em ordem de relógio: rotina, compromissos, âncoras e janelas livres numa lista só (Meu dia no celular).
import type { DayWindow } from '~/composables/utils/dayAllocation';
import type { AnchorDayItem, DayBudgetView } from '~/features/day/composables/useDay';

export type AgendaEntry =
  | {
      type: 'routine' | 'commitment';
      key: string;
      start: number;
      end: number;
      name: string;
      /** sono, refeição, aula...: escolhe o desenho do sinete */
      kind: string;
    }
  | { type: 'anchor'; key: string; start: number; anchor: AnchorDayItem }
  | { type: 'window'; key: string; start: number; index: number; window: DayWindow };

/** Na mesma hora: primeiro o que já está marcado, depois a âncora, depois o tempo livre. */
const ORDER = { routine: 0, commitment: 0, anchor: 1, window: 2 } as const;

export function dayAgenda(
  fixed: DayBudgetView['fixed'],
  windows: DayWindow[],
  anchors: AnchorDayItem[],
  hasQuests: (index: number) => boolean,
): AgendaEntry[] {
  const anchorIds = new Set(anchors.map((anchor) => anchor.blockId));
  const entries: AgendaEntry[] = [
    ...fixed
      // o bloco da âncora já entra como âncora, com os botões dela
      .filter((block) => !anchorIds.has(block.blockId))
      .map((block) => ({
        type: block.isCommitment ? ('commitment' as const) : ('routine' as const),
        key: `f-${block.blockId}-${block.start}`,
        start: block.start,
        end: block.end,
        name: block.name,
        kind: block.kind,
      })),
    ...anchors.map((anchor) => ({
      type: 'anchor' as const,
      key: `a-${anchor.blockId}`,
      start: anchor.start,
      anchor,
    })),
    // a janela que já passou e não tem nada some; o índice continua o da rotina
    ...windows.flatMap((window, index) =>
      window.minutes || hasQuests(index)
        ? [{ type: 'window' as const, key: `w-${index}`, start: window.start, index, window }]
        : [],
    ),
  ];
  return entries.sort((x, y) => x.start - y.start || ORDER[x.type] - ORDER[y.type]);
}
