// Deslize horizontal (swipe) nos cartões do Mural mobile para mover contratos entre colunas do Kanban.
// Trava a direção nos primeiros 10 px para nunca atrapalhar a rolagem vertical e ignora toques em botões internos.
import { computed, onBeforeUnmount, ref, type Ref } from 'vue';
import { vibrate } from '~/composables/ui/useHaptics';
import type { KanbanColumnStatus } from '~/features/tasks/composables/kanbanRules';

export interface SwipeAction {
  to: KanbanColumnStatus;
  label: string;
  sub: string;
  tone: 'todo' | 'doing' | 'done';
}

export interface UsePhoneCardSwipeOptions {
  status: Readonly<Ref<KanbanColumnStatus>>;
  enabled: Readonly<Ref<boolean>>;
  onCommit: (toStatus: KanbanColumnStatus) => void;
  onTargetChange?: (toStatus: KanbanColumnStatus | null) => void;
}

const DIRECTION_LOCK_PX = 10;
const COMMIT_PX = 76;
const MAX_DRAG_PX = 118;
const INTERACTIVE_EXCLUDE = 'button:not(.row-open), a, .row-footer, .row-actions, .row-move-tray';

function clientCoords(event: PointerEvent | TouchEvent): { x: number; y: number } | null {
  if ('touches' in event) {
    const point = event.touches[0] ?? event.changedTouches[0];
    return point ? { x: point.clientX, y: point.clientY } : null;
  }
  return { x: event.clientX, y: event.clientY };
}

function dampOffset(rawDx: number): number {
  const abs = Math.abs(rawDx);
  if (abs <= COMMIT_PX) return rawDx;
  const extra = (abs - COMMIT_PX) * 0.35;
  return Math.sign(rawDx) * Math.min(MAX_DRAG_PX, COMMIT_PX + extra);
}

export function usePhoneCardSwipe(options: UsePhoneCardSwipeOptions) {
  const offsetX = ref(0);
  const swiping = ref(false);
  const armedSide = ref<'left' | 'right' | null>(null);

  let mode: 'idle' | 'pending' | 'scroll' | 'swipe' = 'idle';
  let startX = 0;
  let startY = 0;
  let activePointerId: number | null = null;
  let suppressClick = false;
  let suppressTimer: ReturnType<typeof setTimeout> | null = null;

  /** Ação revelada na esquerda quando o cartão é arrastado para a direita (dx > 0). */
  const leftAction = computed<SwipeAction | null>(() => {
    if (!options.enabled.value) return null;
    if (options.status.value === 'todo') {
      return { to: 'done', label: 'CONCLUIR', sub: 'Marcar cumprida', tone: 'done' };
    }
    if (options.status.value === 'doing') {
      return { to: 'todo', label: 'CONTRATOS', sub: 'Voltar à fila', tone: 'todo' };
    }
    return null;
  });

  /** Ação revelada na direita quando o cartão é arrastado para a esquerda (dx < 0). */
  const rightAction = computed<SwipeAction | null>(() => {
    if (!options.enabled.value) return null;
    if (options.status.value === 'todo') {
      return { to: 'doing', label: 'INICIAR', sub: 'Mover para Em combate', tone: 'doing' };
    }
    if (options.status.value === 'doing') {
      return { to: 'done', label: 'CONCLUIR', sub: 'Mover para Vitórias', tone: 'done' };
    }
    return null;
  });

  function clearSuppressTimer() {
    if (suppressTimer) {
      clearTimeout(suppressTimer);
      suppressTimer = null;
    }
  }

  function scheduleSuppressReset() {
    clearSuppressTimer();
    suppressTimer = setTimeout(() => {
      suppressClick = false;
      suppressTimer = null;
    }, 80);
  }

  function setArmed(side: 'left' | 'right' | null) {
    if (armedSide.value === side) return;
    armedSide.value = side;
    if (side) vibrate('stamp');
    const action = side === 'left' ? leftAction.value : side === 'right' ? rightAction.value : null;
    options.onTargetChange?.(action?.to ?? null);
  }

  function resetGesture() {
    mode = 'idle';
    activePointerId = null;
    offsetX.value = 0;
    swiping.value = false;
    if (armedSide.value !== null) setArmed(null);
  }

  function onPointerDown(event: PointerEvent) {
    if (!options.enabled.value || event.button > 0) return;
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest(INTERACTIVE_EXCLUDE)) return;

    const coords = clientCoords(event);
    if (!coords) return;

    mode = 'pending';
    startX = coords.x;
    startY = coords.y;
    activePointerId = typeof event.pointerId === 'number' ? event.pointerId : null;
    suppressClick = false;
    clearSuppressTimer();
  }

  function onPointerMove(event: PointerEvent) {
    if (mode !== 'pending' && mode !== 'swipe') return;
    if (
      activePointerId !== null &&
      typeof event.pointerId === 'number' &&
      event.pointerId !== activePointerId
    ) {
      return;
    }

    const coords = clientCoords(event);
    if (!coords) return;

    const dx = coords.x - startX;
    const dy = coords.y - startY;

    if (mode === 'pending') {
      if (Math.abs(dx) < DIRECTION_LOCK_PX && Math.abs(dy) < DIRECTION_LOCK_PX) return;
      if (Math.abs(dy) > Math.abs(dx) || Math.abs(dx) <= Math.abs(dy) * 1.2) {
        mode = 'scroll';
        return;
      }
      mode = 'swipe';
      swiping.value = true;
      suppressClick = true;
      const el = event.currentTarget as HTMLElement | null;
      if (activePointerId !== null && typeof el?.setPointerCapture === 'function') {
        try {
          el.setPointerCapture(activePointerId);
        } catch {
          // ignore capture failure on synthetic events
        }
      }
    }

    if (dx > 0 && !leftAction.value) {
      offsetX.value = 0;
      setArmed(null);
      return;
    }
    if (dx < 0 && !rightAction.value) {
      offsetX.value = 0;
      setArmed(null);
      return;
    }

    const damped = dampOffset(dx);
    offsetX.value = damped;
    if (damped >= COMMIT_PX && leftAction.value) setArmed('left');
    else if (damped <= -COMMIT_PX && rightAction.value) setArmed('right');
    else setArmed(null);
  }

  function finishGesture(shouldCommit: boolean) {
    const wasSwiping = mode === 'swipe';
    const side = armedSide.value;
    const action = side === 'left' ? leftAction.value : side === 'right' ? rightAction.value : null;
    resetGesture();
    if (wasSwiping) scheduleSuppressReset();
    if (shouldCommit && action) options.onCommit(action.to);
  }

  function onPointerUp(event: PointerEvent) {
    if (
      activePointerId !== null &&
      typeof event.pointerId === 'number' &&
      event.pointerId !== activePointerId
    ) {
      return;
    }
    if (mode === 'pending' || mode === 'swipe' || mode === 'scroll') finishGesture(true);
  }

  function onPointerCancel() {
    if (mode === 'pending' || mode === 'swipe' || mode === 'scroll') finishGesture(false);
  }

  function consumeClickSuppression(): boolean {
    if (!suppressClick) return false;
    suppressClick = false;
    clearSuppressTimer();
    return true;
  }

  onBeforeUnmount(() => {
    clearSuppressTimer();
    if (armedSide.value !== null) options.onTargetChange?.(null);
  });

  return {
    offsetX,
    swiping,
    leftAction,
    rightAction,
    armedSide,
    consumeClickSuppression,
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerCancel,
  };
}
