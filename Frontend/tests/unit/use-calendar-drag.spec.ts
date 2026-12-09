import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { useCalendarDrag } from '~/features/calendar/composables/useCalendarDrag';

// o jsdom não tem PointerEvent: o evento de mouse leva o `pointerType` que o composable lê
const pointer = (type: string, x: number, y: number, init: Partial<PointerEventInit> = {}) =>
  Object.assign(
    new MouseEvent(type, {
      clientX: x,
      clientY: y,
      button: 0,
      bubbles: true,
      cancelable: true,
      ...init,
    }),
    { pointerType: 'mouse' },
  );

function dayElement(day: string) {
  const el = document.createElement('div');
  el.dataset.day = day;
  const inner = document.createElement('span');
  el.appendChild(inner);
  document.body.appendChild(el);
  return inner;
}

describe('useCalendarDrag', () => {
  let onDrop: Mock<(taskId: string, day: string) => void>;
  let target: HTMLElement | null;

  beforeEach(() => {
    vi.useFakeTimers();
    onDrop = vi.fn<(taskId: string, day: string) => void>();
    target = null;
    document.elementFromPoint = vi.fn(() => target) as never;
  });
  afterEach(() => {
    document.body.innerHTML = '';
    vi.useRealTimers();
  });

  const start = (drag: ReturnType<typeof useCalendarDrag>) =>
    drag.begin(pointer('pointerdown', 10, 10) as PointerEvent, 't1', 'Ditado');

  it('um clique parado não vira arrasto', () => {
    const drag = useCalendarDrag(onDrop);
    start(drag);
    window.dispatchEvent(pointer('pointermove', 12, 12));
    window.dispatchEvent(pointer('pointerup', 12, 12));

    expect(drag.dragging.value).toBeNull();
    expect(drag.wasDrag()).toBe(false);
    expect(onDrop).not.toHaveBeenCalled();
  });

  it('depois de alguns pixels começa o arrasto e acompanha o quadrado sob o ponteiro', () => {
    const drag = useCalendarDrag(onDrop);
    target = dayElement('2026-12-22');
    start(drag);
    window.dispatchEvent(pointer('pointermove', 40, 30));

    expect(drag.dragging.value).toMatchObject({ id: 't1', title: 'Ditado', x: 40, y: 30 });
    expect(drag.overDay.value).toBe('2026-12-22');
  });

  it('soltar sobre um quadrado reagenda e o clique seguinte é ignorado', () => {
    const drag = useCalendarDrag(onDrop);
    target = dayElement('2026-12-22');
    start(drag);
    window.dispatchEvent(pointer('pointermove', 40, 30));
    window.dispatchEvent(pointer('pointerup', 40, 30));

    expect(onDrop).toHaveBeenCalledWith('t1', '2026-12-22');
    expect(drag.dragging.value).toBeNull();
    expect(drag.wasDrag()).toBe(true);
    vi.runAllTimers();
    expect(drag.wasDrag()).toBe(false);
  });

  it('soltar fora de qualquer quadrado não faz nada', () => {
    const drag = useCalendarDrag(onDrop);
    start(drag);
    window.dispatchEvent(pointer('pointermove', 40, 30));
    window.dispatchEvent(pointer('pointerup', 40, 30));

    expect(onDrop).not.toHaveBeenCalled();
  });

  it('Esc cancela o arrasto', () => {
    const drag = useCalendarDrag(onDrop);
    target = dayElement('2026-12-22');
    start(drag);
    window.dispatchEvent(pointer('pointermove', 40, 30));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    window.dispatchEvent(pointer('pointerup', 40, 30));

    expect(onDrop).not.toHaveBeenCalled();
    expect(drag.dragging.value).toBeNull();
  });

  it('ignora o botão direito do mouse e para de ouvir depois de soltar', () => {
    const drag = useCalendarDrag(onDrop);
    drag.begin(pointer('pointerdown', 10, 10, { button: 2 }) as PointerEvent, 't1', 'Ditado');
    window.dispatchEvent(pointer('pointermove', 80, 80));
    expect(drag.dragging.value).toBeNull();

    const spy = vi.spyOn(window, 'removeEventListener');
    start(drag);
    window.dispatchEvent(pointer('pointerup', 10, 10));
    expect(spy).toHaveBeenCalledWith('pointermove', expect.any(Function));
  });
});
