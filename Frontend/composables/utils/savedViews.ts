// Visões salvas do mural: um nome com filtros e ordenação. As três de fábrica ficam no cliente e não se apagam; as do
// usuário vão para as configurações (Backend: até 20, nome de até 40 caracteres). Regras puras, sem tela.
import type { TaskFilters, TaskSort } from '~/composables/utils/taskFilters';

export const MAX_SAVED_VIEWS = 20;
export const MAX_VIEW_NAME = 40;

export interface SavedView {
  id: string;
  name: string;
  filters: TaskFilters;
  sort: TaskSort;
}

export const FACTORY_VIEWS: readonly SavedView[] = [
  {
    id: 'factory:today',
    name: 'Hoje',
    filters: { dueFilter: 'today' },
    sort: { key: 'priority', direction: 'desc' },
  },
  {
    id: 'factory:week',
    name: 'Esta semana',
    filters: { dueFilter: 'week' },
    sort: { key: 'deadline', direction: 'asc' },
  },
  {
    id: 'factory:backlog',
    name: 'Backlog',
    filters: { dueFilter: 'none', statusFilter: 'todo' },
    sort: { key: 'created', direction: 'asc' },
  },
];

export const isFactoryView = (id: string) => FACTORY_VIEWS.some((view) => view.id === id);

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Mensagem de erro para o nome da visão, ou `null` se serve. `ignoreId` é a visão que está sendo renomeada. */
export function validateViewName(
  name: string,
  userViews: SavedView[],
  ignoreId?: string,
): string | null {
  const trimmed = name.trim();
  if (!trimmed) return 'Dê um nome à visão.';
  if (trimmed.length > MAX_VIEW_NAME) return `Use até ${MAX_VIEW_NAME} caracteres.`;
  const taken = [...FACTORY_VIEWS, ...userViews].some(
    (view) => view.id !== ignoreId && sameName(view.name, trimmed),
  );
  return taken ? 'Já existe uma visão com esse nome.' : null;
}

/** Só os filtros com valor: a visão guarda o que estava ligado, não os campos vazios. */
export function compactFilters(filters: TaskFilters): TaskFilters {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(filters)) {
    if (typeof value === 'string' && value) out[key] = value;
  }
  return out as TaskFilters;
}

export function makeView(
  name: string,
  filters: TaskFilters,
  sort: TaskSort,
  now: () => number = Date.now,
  random: () => number = Math.random,
): SavedView {
  return {
    id: `view-${now()}-${Math.floor(random() * 1e6)}`,
    name: name.trim(),
    filters: compactFilters(filters),
    sort: { ...sort },
  };
}

/** Todos os campos de filtro, vazios quando a visão não os usa (para aplicar a visão por cima do que estava ligado). */
export function expandFilters(filters: TaskFilters): Required<Omit<TaskFilters, 'areaProjects'>> {
  return {
    projectFilter: filters.projectFilter ?? '',
    areaFilter: filters.areaFilter ?? '',
    typeFilter: filters.typeFilter ?? '',
    priorityFilter: filters.priorityFilter ?? '',
    statusFilter: filters.statusFilter ?? '',
    difficultyFilter: filters.difficultyFilter ?? '',
    dueFilter: filters.dueFilter ?? '',
    searchQuery: filters.searchQuery ?? '',
  };
}

export const withView = (views: SavedView[], view: SavedView): SavedView[] => [...views, view];
export const withoutView = (views: SavedView[], id: string): SavedView[] =>
  views.filter((view) => view.id !== id);
export const withRenamedView = (views: SavedView[], id: string, name: string): SavedView[] =>
  views.map((view) => (view.id === id ? { ...view, name: name.trim() } : view));
