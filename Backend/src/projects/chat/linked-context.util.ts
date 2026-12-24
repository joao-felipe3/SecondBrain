// As tarefas e os projetos ligados que a conversa do projeto leva em conta (Fase 16, item 25). Regras puras.
import { rankByBm25, tokenize } from '../../shared/text/lexical-search';
import { dueTimeOf } from '../../tasks/domain/task-order';
import type { TaskRecord } from '../../tasks/domain/task.types';
import type { ProjectRecord } from '../domain/project.types';

export const LINK_TUNING = {
  /** Tarefas deste projeto: primeiro as que têm a ver com a pergunta, depois as próximas a fazer. */
  tasks: 6,
  matched: 4,
  projects: 3,
  /** Tarefas abertas mostradas de cada projeto ligado. */
  openTasks: 3,
  /** Nomes em cada linha de ligação. */
  names: 3,
  nameChars: 120,
  noteChars: 160,
} as const;

export const SHARED_PLACES = ['repo', 'folder', 'document'] as const;
export type SharedPlace = (typeof SHARED_PLACES)[number];

/** O que vai para a IA (`text`) e o que a tela mostra quando a resposta se apoiou nela. */
export interface LinkedItem {
  kind: 'task' | 'project';
  title: string;
  why: string;
  text: string;
}

export interface LinkSources {
  question: string;
  project: ProjectRecord;
  projects: readonly ProjectRecord[];
  tasks: readonly TaskRecord[];
  /** Tarefas de fora que uma dependência ou um lugar em comum alcança. */
  outside: readonly TaskRecord[];
  dependencies: ReadonlyArray<{ taskId: string; dependsOnTaskId: string; reason?: string }>;
  /** Projetos que usam o mesmo repositório, pasta ou documento. */
  places: ReadonlyArray<{ projectId: string; place: SharedPlace }>;
  /** Os projetos do plano das semanas, se houver um em curso. */
  plan: ReadonlyArray<{ projectId: string; role: 'main' | 'support' }>;
}

interface ProjectLink {
  project: ProjectRecord;
  reasons: string[];
}

const PLACE_TEXT: Record<SharedPlace, string> = {
  repo: 'usa o mesmo repositório',
  folder: 'usa a mesma pasta',
  document: 'usa o mesmo documento',
};
const STATUS_TEXT: Record<string, string> = {
  doing: 'em andamento',
  review: 'em revisão',
};
const PROJECT_STATUS: Record<string, string> = { completed: 'concluído', archived: 'arquivado' };

const clip = (text: string, max: number) =>
  text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
/** O marcador de fim do bloco não pode vir de dentro do texto. */
const plain = (text: string) => text.replace(/>>>|<<</g, '');
const quoted = (name: string) => `"${clip(name.trim(), LINK_TUNING.nameChars)}"`;
const day = (date?: Date) => (date ? new Date(date).toISOString().slice(0, 10) : null);
const repeats = (task: TaskRecord) =>
  Boolean(task.isRecurringInstance || task.parentRecurringId || task.recurringRule);
const isOpen = (task: TaskRecord) => !task.isConcluded;

function stateOf(task: TaskRecord): string {
  if (task.isConcluded) return 'concluída';
  if (task.waiting) return `aguardando ${plain(clip(task.waiting.for, LINK_TUNING.nameChars))}`;
  if (task.shelf) return 'guardada para depois';
  return STATUS_TEXT[task.status] ?? 'a fazer';
}

const byDeadline = (a: TaskRecord, b: TaskRecord) =>
  dueTimeOf(a) - dueTimeOf(b) || a.id.localeCompare(b.id);

const matching = (tasks: readonly TaskRecord[], question: string, limit: number): TaskRecord[] =>
  rankByBm25(
    tasks.map((task) => ({ task, text: `${task.name} ${task.description ?? ''}` })),
    question,
    limit,
  ).map(({ task }) => task);

/** As dependências entre tarefas que ainda existem, nos dois sentidos. */
class Graph {
  readonly tasks: Map<string, TaskRecord>;
  private readonly before = new Map<string, Map<string, string>>();
  private readonly after = new Map<string, Set<string>>();

  constructor({ tasks, outside, dependencies }: LinkSources) {
    this.tasks = new Map([...outside, ...tasks].map((task) => [task.id, task]));
    for (const { taskId, dependsOnTaskId, reason } of dependencies) {
      if (taskId === dependsOnTaskId || !this.tasks.has(taskId) || !this.tasks.has(dependsOnTaskId))
        continue;
      const before = this.before.get(taskId) ?? new Map<string, string>();
      before.set(dependsOnTaskId, before.get(dependsOnTaskId) || reason?.trim() || '');
      this.before.set(taskId, before);
      this.after.set(dependsOnTaskId, (this.after.get(dependsOnTaskId) ?? new Set()).add(taskId));
    }
  }

  private pick(ids: Iterable<string>): TaskRecord[] {
    const found = [...ids].flatMap((id) => this.tasks.get(id) ?? []);
    return found.sort((a, b) => +a.isConcluded - +b.isConcluded || byDeadline(a, b));
  }

  /** De quais ela depende, as abertas primeiro. */
  needs(id: string): TaskRecord[] {
    return this.pick(this.before.get(id)?.keys() ?? []);
  }

  /** Quais abertas dependem dela. */
  frees(id: string): TaskRecord[] {
    return this.pick(this.after.get(id) ?? []).filter(isOpen);
  }

  reason(id: string, needs: string): string {
    return this.before.get(id)?.get(needs) ?? '';
  }

  /** As abertas que ainda vêm antes das que ela espera. Um ciclo não prende a busca. */
  earlier(id: string): TaskRecord[] {
    const direct = this.needs(id).filter(isOpen);
    const seen = new Set([id, ...direct.map((task) => task.id)]);
    const found: TaskRecord[] = [];
    for (let queue = direct; queue.length;) {
      const next = queue.flatMap((task) => this.needs(task.id).filter(isOpen));
      queue = next.filter((task) => !seen.has(task.id) && Boolean(seen.add(task.id)));
      found.push(...queue);
    }
    return found;
  }
}

/** As que casam com a pergunta; nas vagas que sobram, o que está em andamento, livre e destrava mais. */
function relevantTasks({ tasks, question }: LinkSources, graph: Graph): TaskRecord[] {
  const own = tasks.filter((task) => !repeats(task));
  const matched = matching(own, question, LINK_TUNING.matched);
  const have = new Set(matched.map(({ id }) => id));
  const waits = (task: TaskRecord) => Number(graph.needs(task.id).some(isOpen));
  const next = own
    .filter((task) => isOpen(task) && !task.shelf && !have.has(task.id))
    .sort(
      (a, b) =>
        Number(b.status === 'doing') - Number(a.status === 'doing') ||
        waits(a) - waits(b) ||
        graph.frees(b.id).length - graph.frees(a.id).length ||
        byDeadline(a, b),
    );
  return [...matched, ...next].slice(0, LINK_TUNING.tasks);
}

function describeTask(task: TaskRecord, sources: LinkSources, graph: Graph): LinkedItem {
  const names = new Map(sources.projects.map(({ id, name }) => [id, name]));
  const label = (other: TaskRecord) => {
    const from = other.project !== task.project && other.project && names.get(other.project);
    return `${quoted(other.name)} (${stateOf(other)}${from ? `, do projeto ${quoted(from)}` : ''})`;
  };
  const list = (rows: TaskRecord[]) => {
    const more = rows.length - LINK_TUNING.names;
    const shown = rows.slice(0, LINK_TUNING.names).map(label).join(', ');
    return more > 0 ? `${shown} e mais ${more}` : shown;
  };
  const needs = graph.needs(task.id);
  const frees = graph.frees(task.id);
  const parent = task.parentTaskId ? graph.tasks.get(task.parentTaskId) : undefined;
  const parts = sources.tasks.filter((other) => other.parentTaskId === task.id);
  const notes = needs
    .slice(0, LINK_TUNING.names)
    .flatMap((other) => graph.reason(task.id, other.id) || []);

  const lines = [`Tarefa ${quoted(task.name)}: ${stateOf(task)}`];
  if (isOpen(task) && day(task.deadline)) lines[0] += `, prazo ${day(task.deadline)}`;
  if (isOpen(task) && task.postponeCount) lines[0] += `, adiada ${task.postponeCount} vez(es)`;
  if (needs.length) lines.push(`- Depende de: ${list(needs)}`);
  if (notes.length) lines.push(`- Motivo: ${clip(notes.join('; '), LINK_TUNING.noteChars)}`);
  if (isOpen(task)) {
    const earlier = graph.earlier(task.id);
    if (earlier.length) lines.push(`- Antes dessas ainda vêm: ${list(earlier)}`);
  }
  if (frees.length) lines.push(`- Outras que dependem dela: ${list(frees)}`);
  if (parent) lines.push(`- Faz parte de: ${label(parent)}`);
  if (parts.length) lines.push(`- Tem como partes: ${list(parts.sort(byDeadline))}`);

  const waiting = needs.find(isOpen);
  let why = stateOf(task);
  if (isOpen(task) && waiting) why = `depende de ${quoted(waiting.name)}`;
  else if (isOpen(task) && frees[0]) why = `${quoted(frees[0].name)} depende dela`;
  return {
    kind: 'task',
    title: clip(task.name.trim(), LINK_TUNING.nameChars),
    why,
    text: plain(lines.join('\n')),
  };
}

/** Os outros projetos ligados a este por um fato registrado, com os motivos. O citado na pergunta vem primeiro. */
export function linkedProjects(sources: LinkSources): ProjectLink[] {
  const { project, projects, question, plan, places, dependencies } = sources;
  const reasons = new Map<string, Set<string>>();
  const add = (id: string | undefined, reason: string) => {
    if (id && id !== project.id) reasons.set(id, (reasons.get(id) ?? new Set()).add(reason));
  };

  const asked = new Set(tokenize(question));
  for (const { id, name } of projects) {
    const words = tokenize(name);
    if (words.length && words.every((word) => asked.has(word))) add(id, 'citado na pergunta');
  }
  const { tasks } = new Graph(sources);
  for (const { taskId, dependsOnTaskId } of dependencies) {
    const [task, needed] = [tasks.get(taskId), tasks.get(dependsOnTaskId)];
    if (!task || !needed || task.project === needed.project) continue;
    const sentence = `${quoted(task.name)} depende de ${quoted(needed.name)}`;
    if (task.project === project.id) add(needed.project, sentence);
    if (needed.project === project.id) add(task.project, sentence);
  }
  if (plan.some(({ projectId }) => projectId === project.id)) {
    for (const { projectId, role } of plan) {
      add(projectId, `é o projeto ${role === 'main' ? 'principal' : 'de apoio'} do plano das semanas`);
    }
  }
  for (const { projectId, place } of places) add(projectId, PLACE_TEXT[place]);

  const byId = new Map(projects.map((row) => [row.id, row]));
  return [...reasons]
    .flatMap(([id, found]) => {
      const row = byId.get(id);
      // o projeto da rotina junta o dia a dia: não é assunto deste
      return row && row.kind !== 'routine' ? [{ project: row, reasons: [...found] }] : [];
    })
    .slice(0, LINK_TUNING.projects);
}

function describeLinkedProject(
  { project, reasons }: ProjectLink,
  tasks: readonly TaskRecord[],
  question: string,
): LinkedItem {
  const open = tasks.filter(
    (task) => task.project === project.id && isOpen(task) && !task.shelf && !repeats(task),
  );
  const matched = matching(open, question, LINK_TUNING.openTasks);
  const next = open.filter((task) => !matched.includes(task)).sort(byDeadline);
  const shown = [...matched, ...next].slice(0, LINK_TUNING.openTasks);
  const status = PROJECT_STATUS[project.status];
  const facts = [status ?? `${Math.round(project.progressPercentage || 0)}% concluído`];
  if (!status && day(project.deadline)) facts.push(`prazo ${day(project.deadline)}`);
  const lines = [
    `Projeto ${quoted(project.name)}: ${facts.join(', ')}`,
    `- Ligação: ${reasons.slice(0, LINK_TUNING.names).join('; ')}`,
  ];
  if (shown.length) {
    const names = shown.map((task) => `${quoted(task.name)} (${stateOf(task)})`).join(', ');
    lines.push(`- Tarefas abertas: ${names}`);
  }
  return {
    kind: 'project',
    title: clip(project.name.trim(), LINK_TUNING.nameChars),
    why: reasons[0] ?? '',
    text: plain(lines.join('\n')),
  };
}

/** O recorte que vai para a conversa. `openTasks`: as tarefas abertas dos projetos ligados. */
export function describeLinks(sources: LinkSources, openTasks: readonly TaskRecord[]): LinkedItem[] {
  const graph = new Graph(sources);
  return [
    ...relevantTasks(sources, graph).map((task) => describeTask(task, sources, graph)),
    ...linkedProjects(sources).map((link) => describeLinkedProject(link, openTasks, sources.question)),
  ];
}
