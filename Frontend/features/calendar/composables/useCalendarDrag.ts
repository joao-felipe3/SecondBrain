// Arrastar uma missão de um quadrado do calendário para outro. Usa eventos de ponteiro (não o arrastar do
// HTML5): funciona igual com mouse, caneta e toque, e é fácil de testar. O arrasto só começa depois de
// alguns pixels de movimento, para um clique simples continuar abrindo o cartão da missão.
import { getCurrentInstance, markRaw, onBeforeUnmount, ref } from 'vue';
import type { DayKey } from '~/features/calendar/composables/calendarDays';

const THRESHOLD_PX = 5;

export interface DragState {
  id: string;
  title: string;
  x: number;
  y: number;
}

export function useCalendarDrag(onDrop: (taskId: string, day: DayKey) => void) {
  const dragging = ref<DragState | null>(null);
  /** quadrado sob o ponteiro durante o arrasto */
  const overDay = ref<DayKey | null>(null);

  let pending: { id: string; title: string; x: number; y: number } | null = null;
  let justDragged = false;

  const dayAt = (x: number, y: number): DayKey | null => {
    const element = document.elementFromPoint?.(x, y) as HTMLElement | null | undefined;
    return element?.closest<HTMLElement>('[data-day]')?.dataset.day ?? null;
  };

  function onMove(event: PointerEvent) {
    if (!pending) return;
    if (!dragging.value) {
      if (Math.hypot(event.clientX - pending.x, event.clientY - pending.y) < THRESHOLD_PX) return;
      dragging.value = { id: pending.id, title: pending.title, x: event.clientX, y: event.clientY };
    }
    dragging.value = { ...dragging.value, x: event.clientX, y: event.clientY };
    overDay.value = dayAt(event.clientX, event.clientY);
    event.preventDefault?.();
  }

  function stop(drop: boolean) {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onCancel);
    window.removeEventListener('keydown', onKey);
    const state = dragging.value;
    const day = overDay.value;
    if (state) {
      // o clique que o navegador manda logo depois de soltar não deve abrir nada
      justDragged = true;
      setTimeout(() => (justDragged = false), 0);
    }
    dragging.value = null;
    overDay.value = null;
    pending = null;
    if (state && drop && day) onDrop(state.id, day);
  }
  const onUp = () => stop(true);
  const onCancel = () => stop(false);
  const onKey = (event: KeyboardEvent) => {
    if (event.key === 'Escape') stop(false);
  };

  /** Chame no `pointerdown` do que pode ser arrastado. */
  function begin(event: PointerEvent, id: string, title: string) {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    pending = { id, title, x: event.clientX, y: event.clientY };
    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    window.addEventListener('keydown', onKey);
  }

  /** Verdadeiro se o clique que acaba de chegar é o fim de um arrasto e deve ser ignorado. */
  const wasDrag = () => justDragged;

  if (getCurrentInstance()) onBeforeUnmount(() => stop(false));

  // markRaw: as refs continuam refs mesmo se o objeto passar por um `reactive`
  return markRaw({ dragging, overDay, begin, wasDrag });
}

export type CalendarDrag = ReturnType<typeof useCalendarDrag>;
