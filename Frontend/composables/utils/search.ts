// Busca em tarefas, projetos, notas, estudos, compromissos e vencimentos, no cliente (tudo é carregado antes). Ignora acento e caixa, exige que todas as
// palavras apareçam (no nome ou na descrição) e põe o nome na frente da descrição.
import { taskStatusOf } from '~/composables/utils/taskFilters';
import { isPutAway } from '~/composables/utils/taskShelf';
import { noteSummary, type Note } from '~/composables/utils/notes';
import { DUE_KINDS, fullDay, type DueItem } from '~/composables/utils/dueItems';
import type { StudyOutline } from '~/composables/useStudyOutline';
import type { MaybeTask, TaskLike } from '~/models/Task';
import type { Project } from '~/models/Project';

export type SearchKind = 'task' | 'project' | 'note' | 'track' | 'module' | 'commitment' | 'due';

/** Um compromisso no dia mais próximo dele, como `GET /commitments/index` devolve. */
export interface CommitmentEntry {
  id: string;
  name: string;
  place: string | null;
  note: string | null;
  startMinute: number;
  repeats: boolean;
  on: string;
}

/** Os registros com data, que não são tarefas. */
export interface SearchAgenda {
  commitments: readonly CommitmentEntry[];
  dueItems: readonly DueItem[];
  today: string;
}

export interface SearchHit {
  kind: SearchKind;
  id: string;
  title: string;
  /** Segunda linha do resultado: projeto e status da tarefa, ou "Projeto". */
  subtitle: string;
  /** No compromisso, o dia que o calendário abre. */
  day?: string;
  score: number;
}

export const KIND_ICON: Record<SearchKind, string> = {
  task: '📜',
  project: '📚',
  note: '📝',
  track: '🎓',
  module: '📖',
  commitment: '🗓️',
  due: '⏰',
};

export const SEARCH_LIMIT = 12;

/** Minúsculas, sem acento e com espaços simples: a forma em que o texto é comparado. */
export function normalizeText(value: unknown): string {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

const STATUS_LABEL = {
  todo: 'A fazer',
  doing: 'Em andamento',
  review: 'Em revisão',
  done: 'Concluída',
} as const;

/** Pontos de um texto para a consulta, ou `null` se alguma palavra não aparece nem no nome nem na descrição. */
function scoreEntity(name: string, description: string, query: string, tokens: string[]): number | null {
  let score = 0;
  for (const token of tokens) {
    if (name.includes(token)) {
      score += 40;
      if (name.startsWith(token)) score += 20;
      else if (name.includes(` ${token}`)) score += 10; // começo de uma palavra do nome
    } else if (description.includes(token)) {
      score += 10;
    } else {
      return null;
    }
  }
  if (name === query) score += 100;
  else if (name.startsWith(query)) score += 50;
  else if (name.includes(query)) score += 25;
  return score;
}

const isRecurringTemplate = (task: MaybeTask) =>
  Boolean(task?.recurringRule) && task?.isRecurringInstance === false && !task?.parentRecurringId;

/**
 * Resultados da busca, do mais para o menos relevante. Consulta vazia não devolve nada. Tarefas concluídas valem um
 * pouco menos, projetos um pouco mais (mesmo nome: o projeto vem antes), e o empate vai para o nome mais curto e,
 * depois, para a ordem alfabética.
 */
export function searchEntities(
  rawQuery: string,
  tasks: TaskLike[],
  projects: Project[],
  limit: number = SEARCH_LIMIT,
  notes: readonly Note[] = [],
  tracks: readonly StudyOutline[] = [],
  agenda?: SearchAgenda,
): SearchHit[] {
  const query = normalizeText(rawQuery);
  if (!query) return [];
  const tokens = query.split(' ');

  const projectName = new Map<string, string>();
  for (const project of projects || []) {
    if (project?._id) projectName.set(String(project._id), String(project.name ?? ''));
  }

  const hits: SearchHit[] = [];

  for (const project of projects || []) {
    const id = project?._id ? String(project._id) : '';
    if (!id) continue;
    const score = scoreEntity(
      normalizeText(project.name),
      normalizeText(project.description),
      query,
      tokens,
    );
    if (score === null) continue;
    hits.push({
      kind: 'project',
      id,
      title: String(project.name ?? ''),
      subtitle: 'Projeto',
      score: score + 5,
    });
  }

  for (const task of tasks || []) {
    const id = task?._id || task?.id ? String(task._id || task.id) : '';
    if (!id || isRecurringTemplate(task) || isPutAway(task)) continue;
    const score = scoreEntity(normalizeText(task.name), normalizeText(task.description), query, tokens);
    if (score === null) continue;
    const status = taskStatusOf(task);
    const project = task.project ? projectName.get(String(task.project)) : '';
    hits.push({
      kind: 'task',
      id,
      title: String(task.name ?? ''),
      subtitle: [project, STATUS_LABEL[status]].filter(Boolean).join(' · '),
      score: status === 'done' ? score - 15 : score,
    });
  }

  // a nota perde o empate para o projeto e a tarefa de mesmo nome
  for (const note of notes) {
    const { name } = noteSummary(note);
    const tags = note.tags ?? [];
    const score = scoreEntity(
      normalizeText(name),
      normalizeText(`${note.body} ${tags.join(' ')}`),
      query,
      tokens,
    );
    if (score === null) continue;
    hits.push({
      kind: 'note',
      id: note.id,
      title: name,
      subtitle: ['Nota', ...tags.map((tag) => `#${tag}`)].join(' · '),
      score: score - 5,
    });
  }

  for (const track of tracks) {
    if (track.status === 'archived') continue;
    const name = normalizeText(track.title);
    const score = scoreEntity(name, '', query, tokens);
    if (score !== null)
      hits.push({
        kind: 'track',
        id: track.id,
        title: track.title,
        subtitle: 'Trilha de estudo',
        score: score - 5,
      });
    for (const { id, title } of track.modules) {
      // "capítulo 1 lógica" acha o capítulo certo entre as trilhas
      const found = scoreEntity(normalizeText(title), name, query, tokens);
      // só o nome da trilha não basta: viriam todos os módulos dela
      if (found === null || !tokens.some((token) => normalizeText(title).includes(token))) continue;
      hits.push({ kind: 'module', id, title, subtitle: track.title, score: found - 5 });
    }
  }

  for (const item of agenda?.commitments ?? []) {
    const score = scoreEntity(
      normalizeText(item.name),
      normalizeText(`${item.place ?? ''} ${item.note ?? ''}`),
      query,
      tokens,
    );
    if (score === null) continue;
    const time = [Math.floor(item.startMinute / 60), item.startMinute % 60]
      .map((part) => String(part).padStart(2, '0'))
      .join(':');
    hits.push({
      kind: 'commitment',
      id: item.id,
      title: item.name,
      subtitle: ['Compromisso', `${fullDay(item.on)} às ${time}`, item.place]
        .filter(Boolean)
        .join(' · '),
      day: item.on,
      // o que já passou vale menos, como a tarefa concluída
      score: item.on < agenda!.today ? score - 15 : score - 5,
    });
  }

  for (const item of agenda?.dueItems ?? []) {
    const kind = DUE_KINDS[item.kind];
    const score = scoreEntity(
      normalizeText(item.name),
      normalizeText(`${kind.title} ${item.note ?? ''}`),
      query,
      tokens,
    );
    if (score === null) continue;
    hits.push({
      kind: 'due',
      id: item.id,
      title: item.name,
      subtitle: [kind.title, item.closed ? 'resolvido' : `vence ${fullDay(item.dueOn)}`].join(' · '),
      score: item.closed ? score - 15 : score - 5,
    });
  }

  return hits
    .sort(
      (a, b) =>
        b.score - a.score || a.title.length - b.title.length || a.title.localeCompare(b.title, 'pt-BR'),
    )
    .slice(0, limit);
}
