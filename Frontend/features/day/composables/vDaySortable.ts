// Arrastar missões entre a bandeja e as janelas (SortableJS). O Vue é o dono do DOM: ao soltar, o elemento volta para
// onde estava e só o estado muda.
import Sortable, { type SortableEvent } from 'sortablejs';
import type { Directive } from 'vue';

export interface DayDrop {
  chipId: string;
  /** Índice da janela, ou `null` quando a missão volta para a bandeja. */
  to: number | null;
  position: number;
}

export interface DaySortableOptions {
  onDrop: (drop: DayDrop) => void;
  onDrag?: (chipId: string | null) => void;
  /** A bandeja não se reordena (a ordem dela é a do plano). */
  sort?: boolean;
}

type Host = HTMLElement & { _day?: { sortable: Sortable; options: DaySortableOptions } };

/** O que o soltar significa. `data-zone` é o índice da janela ou "tray". */
export function dropOf(event: Pick<SortableEvent, 'item' | 'to' | 'newDraggableIndex'>): DayDrop {
  const zone = event.to.dataset.zone;
  return {
    chipId: event.item.dataset.chip ?? '',
    to: zone === 'tray' || zone === undefined ? null : Number(zone),
    position: event.newDraggableIndex ?? 0,
  };
}

export const vDaySortable: Directive<Host, DaySortableOptions> = {
  mounted(el, binding) {
    let home: { parent: Node; next: Node | null } | null = null;
    const state = { options: binding.value, sortable: null as unknown as Sortable };
    el._day = state;
    state.sortable = Sortable.create(el, {
      group: 'day',
      draggable: '[data-chip]',
      sort: binding.value.sort ?? true,
      filter: '[data-no-drag]',
      preventOnFilter: false,
      animation: 150,
      ghostClass: 'drag-ghost',
      // a janela vazia é baixa: soltar perto dela já vale
      emptyInsertThreshold: 28,
      // no toque, segurar um instante: senão rolar a lista arrasta a missão
      delay: 180,
      delayOnTouchOnly: true,
      onStart: (event) => {
        home = { parent: event.item.parentNode!, next: event.item.nextSibling };
        state.options.onDrag?.(event.item.dataset.chip ?? null);
      },
      onEnd: (event) => {
        const drop = dropOf(event);
        const moved = event.from !== event.to || event.oldIndex !== event.newIndex;
        home?.parent.insertBefore(event.item, home.next);
        home = null;
        state.options.onDrag?.(null);
        if (moved && drop.chipId) state.options.onDrop(drop);
      },
    });
  },
  updated(el, binding) {
    if (el._day) el._day.options = binding.value;
  },
  unmounted(el) {
    el._day?.sortable.destroy();
    delete el._day;
  },
};
