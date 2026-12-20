import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue';
import type { Task } from '~/models/Task';
import type { KanbanColumnStatus } from '~/features/tasks/composables/kanbanRules';
import {
  paperLayoutForWidth,
  PAPER_SIZE,
  JOURNAL_PAPER_LAYOUT,
  SCENE_PAPER_LAYOUT,
} from '~/features/tasks/composables/useTasksScene';

interface Options {
  tasksByStatus: Ref<Record<KanbanColumnStatus, Task[]>>;
  /** as colunas montadas agora (no diário, só a da aba ativa) */
  renderedColumns: Ref<Array<{ status: KanbanColumnStatus }>>;
  layoutMode: () => 'scene' | 'journal';
  /** total de tarefas recebidas: mudou, recalcula o lote visível */
  taskCount: () => number | undefined;
  /** limite cognitivo inicial (padrão 7±2) */
  initialLimit?: () => number;
}

/**
 * Colunas do quadro (saiu do `KanbanBoard.vue`, F-04 da Fase 7): quantas folhas cada coluna mostra (lote inicial e
 * mais um lote quando a rolagem chega ao fim) e quantas folhas cabem por linha, medidas pela largura de cada painel.
 * Cuida dos próprios observadores (rolagem e tamanho) no ciclo de vida do componente que a usa.
 */
export function useKanbanColumns({
  tasksByStatus,
  renderedColumns,
  layoutMode,
  taskCount,
  initialLimit,
}: Options) {
  // --- Lazy rendering / infinite scroll per column ---
  const getInitialBatch = () => Math.max(5, Math.min(9, initialLimit?.() ?? 7));
  const INITIAL_BATCH = getInitialBatch();
  const BATCH_SIZE = 7;

  const visibleCountByStatus = ref<Record<KanbanColumnStatus, number>>({
    todo: INITIAL_BATCH,
    doing: INITIAL_BATCH,
    done: INITIAL_BATCH,
  });

  const visibleTasksByStatus = computed<Record<KanbanColumnStatus, Task[]>>(() => {
    return {
      todo: tasksByStatus.value.todo.slice(0, visibleCountByStatus.value.todo),
      doing: tasksByStatus.value.doing.slice(0, visibleCountByStatus.value.doing),
      done: tasksByStatus.value.done.slice(0, visibleCountByStatus.value.done),
    };
  });

  const columnBodyRefs = new Map<KanbanColumnStatus, HTMLElement>();
  const sentinelRefs = new Map<KanbanColumnStatus, HTMLElement>();
  const observers = new Map<KanbanColumnStatus, IntersectionObserver>();

  function setColumnBodyRef(status: KanbanColumnStatus, el: unknown) {
    if (el instanceof HTMLElement) columnBodyRefs.set(status, el);
  }

  function setSentinelRef(status: KanbanColumnStatus, el: unknown) {
    if (el instanceof HTMLElement) sentinelRefs.set(status, el);
  }

  function clampVisibleCounts() {
    const maxTodo = tasksByStatus.value.todo.length;
    const maxDoing = tasksByStatus.value.doing.length;
    const maxDone = tasksByStatus.value.done.length;

    const batch = getInitialBatch();
    const clamp = (count: number, max: number) =>
      max === 0 ? 0 : Math.min(Math.max(batch, count), max);
    visibleCountByStatus.value = {
      todo: clamp(visibleCountByStatus.value.todo, maxTodo),
      doing: clamp(visibleCountByStatus.value.doing, maxDoing),
      done: clamp(visibleCountByStatus.value.done, maxDone),
    };
  }

  function resetToCognitiveLimit() {
    const batch = getInitialBatch();
    visibleCountByStatus.value = {
      todo: Math.min(batch, tasksByStatus.value.todo.length),
      doing: Math.min(batch, tasksByStatus.value.doing.length),
      done: Math.min(batch, tasksByStatus.value.done.length),
    };
  }

  function bump(status: KanbanColumnStatus) {
    const max = tasksByStatus.value[status].length;
    const current = visibleCountByStatus.value[status];
    if (current >= max) return;

    visibleCountByStatus.value = {
      ...visibleCountByStatus.value,
      [status]: Math.min(current + BATCH_SIZE, max),
    };
  }

  async function setupObservers() {
    await nextTick();

    for (const status of ['todo', 'doing', 'done'] as KanbanColumnStatus[]) {
      observers.get(status)?.disconnect();
      observers.delete(status);

      const root = columnBodyRefs.get(status);
      const sentinel = sentinelRefs.get(status);
      if (!root || !sentinel) continue;

      const obs = new IntersectionObserver(
        (entries) => {
          const isJsdom = root.clientHeight === 0 && root.scrollHeight === 0;
          if (!isJsdom && root.scrollTop <= 2) return;
          if (entries.some((e) => e.isIntersecting)) bump(status);
        },
        {
          root,
          rootMargin: '200px 0px 200px 0px',
          threshold: 0,
        },
      );

      obs.observe(sentinel);
      observers.set(status, obs);
    }
  }

  // --- Folhas por linha e escala, medidas pela largura real de cada painel ---
  type PaperLayout = { perRow: number; scale: number };
  const paperLayouts = ref<Partial<Record<KanbanColumnStatus, PaperLayout>>>({});
  let resizeObserver: ResizeObserver | null = null;

  function measureColumns() {
    const next: Partial<Record<KanbanColumnStatus, PaperLayout>> = {};
    const widths = new Map<KanbanColumnStatus, number>();
    for (const col of renderedColumns.value) {
      const el = columnBodyRefs.get(col.status);
      if (el?.isConnected) widths.set(col.status, el.clientWidth);
    }
    if (!widths.size) return;
    // na cena as 3 colunas usam a mesma escala (a do painel mais estreito): os painéis pintados têm
    // larguras um pouco diferentes e, sem isso, uma coluna podia ficar com 2 folhas pequenas por linha
    // e a vizinha com 1 folha grande
    const sceneWidth = Math.min(...widths.values());
    for (const [status, width] of widths) {
      next[status] =
        layoutMode() === 'journal'
          ? paperLayoutForWidth(width, JOURNAL_PAPER_LAYOUT)
          : paperLayoutForWidth(sceneWidth, SCENE_PAPER_LAYOUT);
    }
    paperLayouts.value = next;
  }

  async function observeColumnSizes() {
    await nextTick();
    if (typeof ResizeObserver === 'undefined') return;
    resizeObserver?.disconnect();
    resizeObserver = new ResizeObserver(() => measureColumns());
    for (const col of renderedColumns.value) {
      const el = columnBodyRefs.get(col.status);
      if (el?.isConnected) resizeObserver.observe(el);
    }
    measureColumns();
  }

  function columnBodyStyle(status: KanbanColumnStatus) {
    const layout = paperLayouts.value[status] ?? { perRow: 2, scale: 0.85 };
    const cardW = Math.round(PAPER_SIZE.width * layout.scale);
    // na cena as folhas da mesma linha se sobrepõem: a coluna da grade é mais estreita que a folha e o vão
    // some; a folha (centralizada na coluna) transborda metade da sobreposição para cada lado
    const overlap =
      layoutMode() === 'scene' && layout.perRow > 1 ? (SCENE_PAPER_LAYOUT.overlap ?? 0) : 0;
    const style: Record<string, string> = {
      '--paper-scale': String(layout.scale),
      '--card-w': `${cardW}px`,
      '--card-h': `${Math.round(PAPER_SIZE.height * layout.scale)}px`,
      gridTemplateColumns: `repeat(${layout.perRow}, ${Math.round(cardW * (1 - overlap))}px)`,
    };
    if (overlap > 0) style.columnGap = '0px';
    return style;
  }

  onMounted(() => {
    clampVisibleCounts();
    setupObservers();
    observeColumnSizes();
  });

  // trocar de aba no diário monta outra coluna: refaz observadores de rolagem e de tamanho
  watch(renderedColumns, () => {
    setupObservers();
    observeColumnSizes();
  });

  onBeforeUnmount(() => {
    for (const obs of observers.values()) obs.disconnect();
    observers.clear();
    resizeObserver?.disconnect();
    resizeObserver = null;
  });

  watch(getInitialBatch, () => {
    resetToCognitiveLimit();
    setupObservers();
  });

  watch(
    () => [
      taskCount(),
      tasksByStatus.value.todo.length,
      tasksByStatus.value.doing.length,
      tasksByStatus.value.done.length,
    ],
    () => {
      clampVisibleCounts();
      setupObservers();
    },
  );

  return { visibleTasksByStatus, setColumnBodyRef, setSentinelRef, columnBodyStyle, bumpVisible: bump };
}
