// Estado da tela de calendário: visão (mês ou semana), dia mostrado e escolhido, marcas de cada dia
// (tarefas, hábitos, prazos de projetos e ondas) e o reagendamento por arrastar.
import { computed, markRaw, ref, watch } from 'vue';
import { useCalendarFilters } from '~/features/calendar/composables/useCalendarFilters';
import { useDueItems } from '~/composables/useDueItems';
import { useCommitments } from '~/features/calendar/composables/useCommitments';
import { useTaskStore } from '~/stores/task';
import { useProjectStore } from '~/stores/project';
import { useApi } from '~/composables/api/useApi';
import { notify } from '~/composables/ui/useNotice';
import { vibrate } from '~/composables/ui/useHaptics';
import { isWaiting, type TaskWaiting } from '~/composables/utils/waiting';
import { useSettings } from '~/composables/useSettings';
import {
  addDays,
  agendaDays,
  buildMonthGrid,
  buildWeek,
  commitmentItems,
  dayKey,
  dayToDeadline,
  deadlineDay,
  dueCalendarItems,
  groupByDay,
  longDayLabel,
  monthTitle,
  projectDeadlineItems,
  shiftMonth,
  taskItems,
  visibleRange,
  waveItems,
  weekTitle,
  type CalendarItem,
  type CalendarWave,
  type DayKey,
} from '~/features/calendar/composables/calendarDays';

/** quanto tempo o selo fica com a classe de carimbo (a animação dura um pouco menos) */
export const STAMP_MS = 900;

export type CalendarView = 'month' | 'week';
export type AgendaTab = 'day' | 'week' | 'plan';

export function useCalendar() {
  const taskStore = useTaskStore();
  const projectStore = useProjectStore();
  const { effective: settings } = useSettings();

  const todayKey = ref<DayKey>(dayKey(new Date()));
  const view = ref<CalendarView>('month');
  /** um dia qualquer do mês (ou da semana) mostrado */
  const cursor = ref<DayKey>(todayKey.value);
  const selected = ref<DayKey>(todayKey.value);
  const agendaTab = ref<AgendaTab>('day');
  const showAgenda = (tab: AgendaTab) => {
    agendaTab.value = tab;
  };
  const waves = ref<CalendarWave[]>([]);
  /** ids de missões cujo selo acabou de ser carimbado (movidas ou concluídas): a tela anima por ~0,9 s */
  const stamped = ref<string[]>([]);

  const cells = computed(() =>
    view.value === 'month'
      ? buildMonthGrid(cursor.value, todayKey.value)
      : buildWeek(cursor.value, todayKey.value),
  );
  const title = computed(() =>
    view.value === 'month' ? monthTitle(cursor.value) : weekTitle(cells.value),
  );

  // filtros próprios do calendário (não são os do mural)
  const calendarFilters = useCalendarFilters();
  const projectsList = computed(() => projectStore.projects ?? []);
  // o Cotidiano não tem prazo de verdade: só os projetos com meta viram marca no calendário
  const goalProjectsList = computed(() => projectsList.value.filter((p) => p.kind !== 'routine'));

  const { commitments, loadCommitments, saveCommitment, removeCommitment } = useCommitments();

  const { items: dueItems, ensure: ensureDueItems } = useDueItems();

  const items = computed<CalendarItem[]>(() => [
    // sem projeto: com um escolhido no filtro, saem da tela
    ...(calendarFilters.matchesProject(undefined)
      ? [...commitmentItems(commitments.value), ...dueCalendarItems(dueItems.value)]
      : []),
    ...taskItems(calendarFilters.filterTasks(taskStore.tasks ?? [], todayKey.value), projectsList.value),
    ...projectDeadlineItems(goalProjectsList.value).filter((item) =>
      calendarFilters.matchesProject(item.projectId),
    ),
    ...waveItems(waves.value).filter((item) => calendarFilters.matchesProject(item.projectId)),
  ]);
  const byDay = computed(() => groupByDay(items.value));
  const itemsOf = (key: DayKey): CalendarItem[] => byDay.value.get(key) ?? [];

  const selectedItems = computed(() => itemsOf(selected.value));
  const selectedLabel = computed(() => longDayLabel(selected.value));
  /** hoje e os próximos 7 dias, só os que têm algo */
  const upcoming = computed(() =>
    agendaDays(todayKey.value)
      .map((day) => ({ day, label: longDayLabel(day), items: itemsOf(day) }))
      .filter((group) => group.items.length > 0),
  );

  // ---- navegação ----
  function previous() {
    cursor.value = view.value === 'month' ? shiftMonth(cursor.value, -1) : addDays(cursor.value, -7);
  }
  function next() {
    cursor.value = view.value === 'month' ? shiftMonth(cursor.value, 1) : addDays(cursor.value, 7);
  }
  function goToday() {
    todayKey.value = dayKey(new Date());
    cursor.value = todayKey.value;
    selected.value = todayKey.value;
  }
  function select(key: DayKey) {
    selected.value = key;
    // clicar num dia vizinho do mês leva a grade para o mês dele
    if (view.value === 'month' && !cells.value.find((c) => c.key === key)?.inMonth) {
      cursor.value = key;
    }
  }
  function setView(next: CalendarView) {
    if (next === view.value) return;
    view.value = next;
    // a semana mostrada é a do dia escolhido; ao voltar ao mês, ele é o mês do dia escolhido
    cursor.value = selected.value;
  }

  // ---- ondas (todas as de um período, numa chamada só) ----
  let waveRequest = 0;
  async function loadWaves() {
    const { from, to } = visibleRange(cursor.value, view.value, todayKey.value);
    const request = ++waveRequest;
    const { data, error } = await useApi(`/calendar/waves?from=${from}&to=${to}`).get();
    // uma resposta atrasada de um mês anterior não pode sobrescrever a atual
    if (request !== waveRequest) return;
    if (error) {
      console.error('Falha ao carregar as ondas do calendário', error);
      return;
    }
    waves.value = Array.isArray(data) ? data : [];
  }
  /** O período na tela e os próximos dias, que a agenda lista. */
  async function loadDated() {
    const { from, to } = visibleRange(cursor.value, view.value, todayKey.value);
    const last = agendaDays(todayKey.value).at(-1)!;
    await loadCommitments(from < todayKey.value ? from : todayKey.value, to > last ? to : last);
  }
  watch([cursor, view], () => {
    void loadWaves();
    void loadDated();
  });

  async function load() {
    await Promise.all([
      taskStore.loadTasks?.(),
      projectStore.loadProjects?.(),
      loadWaves(),
      loadDated(),
      ensureDueItems(),
    ]);
  }

  function stamp(id: string) {
    stamped.value = [...stamped.value.filter((x) => x !== id), id];
    setTimeout(() => (stamped.value = stamped.value.filter((x) => x !== id)), STAMP_MS);
  }

  // ---- ações sobre tarefas ----
  const taskById = (id: string) =>
    (taskStore.tasks ?? []).find((t: any) => String(t._id ?? t.id) === id);

  /** A que espera por alguém não tem prazo correndo: o que muda de lugar é o dia de cobrar. */
  async function moveFollowUp(taskId: string, waiting: TaskWaiting, toDay: DayKey): Promise<boolean> {
    if (waiting.followUpOn === toDay) return false;
    try {
      await taskStore.startWaiting(taskId, { for: waiting.for, followUpOn: toDay });
    } catch {
      notify('Não foi possível mudar o dia de cobrar. Tente de novo.', 'error');
      return false;
    }
    notify(`Cobrar ${longDayLabel(toDay).toLowerCase()}.`, 'success');
    stamp(taskId);
    return true;
  }

  /** Muda o prazo de uma tarefa para outro dia, com volta atrás se o servidor recusar. */
  async function reschedule(taskId: string, toDay: DayKey): Promise<boolean> {
    const task = taskById(taskId);
    if (!task) return false;
    if (task.isConcluded === true || task.status === 'done') {
      notify('Missões concluídas não mudam de prazo.', 'info');
      return false;
    }
    if (isWaiting(task)) return moveFollowUp(taskId, task.waiting!, toDay);
    if (deadlineDay(task.deadline) === toDay) return false;

    const previousDeadline = task.deadline;
    const deadline = dayToDeadline(toDay);
    task.deadline = deadline;
    const saved = await taskStore.updateTask(taskId, { deadline } as any);
    if (!saved) {
      const current = taskById(taskId);
      if (current) current.deadline = previousDeadline;
      notify('Não foi possível mudar o prazo da missão. Tente de novo.', 'error');
      return false;
    }
    notify(`Prazo movido para ${longDayLabel(toDay).toLowerCase()}.`, 'success');
    stamp(taskId);
    return true;
  }

  async function conclude(taskId: string): Promise<boolean> {
    const done = await taskStore.concludeTask(taskId);
    if (!done) {
      notify('Não foi possível concluir a missão.', 'error');
      return false;
    }
    if (settings.value.microCelebrationEnabled) stamp(taskId);
    vibrate('stamp');
    return true;
  }

  // markRaw: quem recebe este objeto como prop usa `.value` nas refs; um `reactive` por cima as desembrulharia
  return markRaw({
    showAgenda,
    todayKey,
    view,
    cursor,
    selected,
    agendaTab,
    stamped,
    cells,
    title,
    items,
    itemsOf,
    selectedItems,
    selectedLabel,
    upcoming,
    waves,
    commitments,
    saveCommitment,
    removeCommitment,
    previous,
    next,
    goToday,
    select,
    setView,
    load,
    loadWaves,
    reschedule,
    conclude,
    taskById,
  });
}
