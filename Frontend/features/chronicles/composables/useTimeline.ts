// "O que aconteceu?": a linha do tempo do Salão de Crônicas, em páginas de dias inteiros.
import { computed, onMounted, ref, watch } from 'vue';
import { useApiFetch } from '~/composables/useApiFetch';
import { getUserId } from '~/composables/utils/userId';

export interface TimelineItem {
  id: string;
  kind: 'task' | 'note' | 'memory' | 'bard' | 'mentor' | 'relic';
  title: string;
  body: string | null;
  project: string | null;
  ai: boolean;
  occurredAt: string;
}

interface TimelinePage {
  timeline: TimelineItem[];
  /** De onde continuar; `null` quando não há nada mais antigo. */
  nextBefore: string | null;
}

export interface TimelineDay {
  key: string;
  label: string;
  /** "3 feitas": só quando há mais de uma tarefa no dia. */
  done: string;
  items: TimelineItem[];
}

export const TIMELINE_FILTERS = [
  { id: 'all', label: 'Tudo' },
  { id: 'task', label: 'Tarefas' },
  { id: 'note', label: 'Notas' },
  { id: 'memory', label: 'Memórias' },
] as const;
export type TimelineFilter = (typeof TIMELINE_FILTERS)[number]['id'];

const EMPTY: Record<TimelineFilter, string> = {
  all: 'O que você concluir e anotar aparece aqui, dia por dia.',
  task: 'Nenhuma tarefa concluída ainda.',
  note: 'Nenhuma nota ainda. Na Descarga, escolha guardar como nota.',
  memory: 'O fim de cada projeto fica guardado aqui.',
};

export const emptyText = (filter: TimelineFilter, game: boolean) =>
  game && filter === 'memory' ? 'A cada 5 níveis, o Bardo guarda aqui o que você fez.' : EMPTY[filter];

const dayOf = (date: Date) => date.toLocaleDateString('sv');

/** "Hoje", "Ontem" ou "Terça, 22 de dezembro" (com o ano, se for outro). */
export function dayLabel(date: Date, now: Date = new Date()): string {
  if (dayOf(date) === dayOf(now)) return 'Hoje';
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (dayOf(date) === dayOf(yesterday)) return 'Ontem';
  const weekday = date.toLocaleDateString('pt-BR', { weekday: 'long' }).replace('-feira', '');
  const day = date.toLocaleDateString('pt-BR', {
    day: 'numeric',
    month: 'long',
    year: date.getFullYear() === now.getFullYear() ? undefined : 'numeric',
  });
  return `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)}, ${day}`;
}

export function groupByDay(items: TimelineItem[], now: Date = new Date()): TimelineDay[] {
  const days = new Map<string, TimelineItem[]>();
  for (const item of items) {
    const key = dayOf(new Date(item.occurredAt));
    days.set(key, [...(days.get(key) ?? []), item]);
  }
  return [...days].map(([key, dayItems]) => {
    const tasks = dayItems.filter((item) => item.kind === 'task').length;
    return {
      key,
      label: dayLabel(new Date(dayItems[0]!.occurredAt), now),
      done: tasks > 1 ? `${tasks} feitas` : '',
      items: dayItems,
    };
  });
}

export function useTimeline() {
  const { get } = useApiFetch();
  const filter = ref<TimelineFilter>('all');
  const items = ref<TimelineItem[]>([]);
  const nextBefore = ref<string | null>(null);
  const state = ref<'loading' | 'ready' | 'failed'>('loading');
  /** Buscando os dias mais antigos; `failed` deixa tentar de novo no mesmo botão. */
  const older = ref<'idle' | 'loading' | 'failed'>('idle');
  /** Só vale a resposta do último pedido: trocar de filtro no meio não mistura as listas. */
  let turn = 0;

  const fetchPage = (before: string | null) => {
    const query = new URLSearchParams();
    if (filter.value !== 'all') query.set('kind', filter.value);
    if (before) query.set('before', before);
    const search = query.size ? `?${query}` : '';
    return get<TimelinePage>(`/chronicles/${encodeURIComponent(getUserId())}/timeline${search}`);
  };

  async function load() {
    const mine = ++turn;
    if (!items.value.length) state.value = 'loading';
    older.value = 'idle';
    try {
      const page = await fetchPage(null);
      if (mine !== turn) return;
      items.value = page.timeline ?? [];
      nextBefore.value = page.nextBefore ?? null;
      state.value = 'ready';
    } catch {
      if (mine !== turn) return;
      items.value = [];
      nextBefore.value = null;
      state.value = 'failed';
    }
  }

  async function loadOlder() {
    if (!nextBefore.value || older.value === 'loading') return;
    const mine = turn;
    older.value = 'loading';
    try {
      const page = await fetchPage(nextBefore.value);
      if (mine !== turn) return;
      items.value = [...items.value, ...page.timeline];
      nextBefore.value = page.nextBefore;
      older.value = 'idle';
    } catch {
      if (mine === turn) older.value = 'failed';
    }
  }

  watch(filter, () => {
    items.value = [];
    nextBefore.value = null;
    void load();
  });
  onMounted(load);

  return {
    filter,
    days: computed(() => groupByDay(items.value)),
    hasOlder: computed(() => nextBefore.value !== null),
    state,
    older,
    load,
    loadOlder,
  };
}
