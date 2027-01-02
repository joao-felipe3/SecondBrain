import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { BrainDumpService } from '../cognitive/services/brain-dump.service';
import { localDayKey, normalizeTzOffset } from '../gamification/rules/game-days.util';
import { GameLedgerService } from '../gamification/services/game-ledger.service';
import { LifeAreasService } from '../life-areas/life-areas.service';
import { NOTE_LIMITS } from '../notes/note.schema';
import { NotesService } from '../notes/notes.service';
import type { ProjectPatch, ProjectRecord } from '../projects/domain/project.types';
import { ensureRoutineProject } from '../projects/domain/routine-project';
import { ProjectRepository } from '../projects/repositories/project.repository';
import { DayPlanService } from '../projects/services/planning/day-plan.service';
import { deadlineDayKey } from '../projects/services/planning/day-plan.util';
import { RoutineService } from '../routine/routine.service';
import { clockOf } from '../routine/routine.util';
import type { TaskChecklistEntry, TaskRecord } from '../tasks/domain/task.types';
import { TaskRepository, type TaskCriteria } from '../tasks/repositories/task.repository';
import { TRASH_DAYS } from '../tasks/schemas/task-trash.schema';
import { isSeriesTemplate } from '../tasks/services/workflow/utils/habit-series.utils';
import { TasksWriteService } from '../tasks/services/workflow/write.service';
import { TasksService } from '../tasks/tasks.service';
import { pick, plain } from './names.util';

export const ASSISTANT_LIMITS = {
  taskName: 140,
  projectName: 140,
  description: 2000,
  checklistItems: 50,
  checklistItem: 300,
  dump: 500,
  noteTitle: NOTE_LIMITS.title,
  noteBody: NOTE_LIMITS.body,
  /** Quanto uma resposta lista. O total vai junto, para o corte não passar por lista completa. */
  tasks: 50,
  notes: 20,
  preview: 160,
} as const;

const MINUTE_MS = 60_000;
const EDITOR = 'claude';
/** A cor com que o app abre um projeto novo. */
const PROJECT_COLOR = '#D2B48C';
const PROJECT_STATE: Record<string, string> = {
  active: 'em andamento',
  pending: 'pendente',
  'in-progress': 'em andamento',
  completed: 'concluído',
  archived: 'arquivado',
};
/** Concluir pede o desfecho nas Crônicas, e arquivar tira as tarefas do mural: os dois são só no app. */
const OPEN_STATES = { pendente: 'pending', 'em andamento': 'in-progress' } as const;

export interface TaskSearch {
  text?: string;
  project?: string;
  state: 'abertas' | 'concluidas' | 'todas';
}
export interface NewTask {
  name: string;
  description?: string;
  /** AAAA-MM-DD. */
  day?: string;
  project?: string;
  priority?: number;
  checklist?: string[];
  /** Estimativa. Sem ela, um pomodoro. */
  minutes?: number;
}
/** O que não vier fica como está. `day: null` tira o prazo, e `checklist: []` tira a lista. */
export interface TaskChanges {
  name?: string;
  description?: string;
  day?: string | null;
  project?: string;
  priority?: number;
  checklist?: (string | { item: string; done?: boolean })[];
}
export interface NewProject {
  name: string;
  description?: string;
  /** AAAA-MM-DD. Sem ele, hoje. */
  start?: string;
  deadline: string;
  area?: string;
}
/** O que não vier fica como está. `area: null` tira a área. */
export interface ProjectChanges {
  name?: string;
  description?: string;
  start?: string;
  deadline?: string;
  state?: keyof typeof OPEN_STATES;
  area?: string | null;
}
export interface NewNote {
  title: string;
  body: string;
  area?: string;
  isPrivate: boolean;
}

/** Todas as palavras, sem ligar para acento nem maiúscula. */
function matcher(query = '') {
  const words = plain(query).split(/\s+/).filter(Boolean);
  return (text: string) => {
    const where = plain(text);
    return words.every((word) => where.includes(word));
  };
}

/** Para ordenar: a sem prazo vem depois de todas. */
const dueTime = ({ deadline }: TaskRecord) =>
  deadline ? new Date(deadline).getTime() : Number.MAX_SAFE_INTEGER;

/** Meio-dia UTC do dia pedido. `2026-02-31` viraria março: recusa em vez de adivinhar. */
function noonOf(day: string): Date {
  const noon = new Date(`${day}T12:00:00Z`);
  if (Number.isNaN(noon.getTime()) || noon.toISOString().slice(0, 10) !== day) {
    throw new BadRequestException('Esse dia não existe.');
  }
  return noon;
}

/** As três estimativas em volta do tempo dito, para o esperado dar exatamente ele. */
const pertOf = (minutes: number) => ({
  pertOptimisticMinutes: Math.round(minutes * 0.75),
  pertMostLikelyMinutes: minutes,
  pertPessimisticMinutes: 2 * minutes - Math.round(minutes * 0.75),
});

/** Início e prazo de projeto são datas de calendário: o dia vem do texto, sem deslocar pelo fuso. */
const calendarDay = (date: Date) => new Date(date).toISOString().slice(0, 10);

function refuseBackwards(start: string, deadline: string): void {
  if (noonOf(deadline) < noonOf(start)) {
    throw new BadRequestException('O prazo vem antes do início.');
  }
}

function refuseRepeated(projects: ProjectRecord[], name: string): void {
  const same = projects.find((one) => plain(one.name) === plain(name));
  if (same) throw new BadRequestException(`Já existe um projeto chamado "${same.name}".`);
}

/** O passo que continua com o mesmo texto continua marcado. */
function checklistOf(
  items: NonNullable<TaskChanges['checklist']>,
  before: TaskRecord['checklist'] = [],
): TaskChecklistEntry[] {
  const old = before.filter((entry): entry is TaskChecklistEntry => typeof entry !== 'string');
  return items.map((entry, order) => {
    const { item, done } = typeof entry === 'string' ? { item: entry, done: undefined } : entry;
    const same = old.find((one) => one.item === item);
    const completed = done ?? same?.completed ?? false;
    return {
      item,
      completed,
      order,
      ...(completed ? { completedAt: same?.completedAt ?? new Date() } : {}),
    };
  });
}

/** O que o Claude consulta, cria, edita e apaga (ADR-040). Apagar manda para a lixeira; concluir é só no app. */
@Injectable()
export class AssistantService {
  constructor(
    private readonly tasks: TaskRepository,
    private readonly taskWriter: TasksService,
    private readonly taskEditor: TasksWriteService,
    private readonly projects: ProjectRepository,
    private readonly plans: DayPlanService,
    private readonly routine: RoutineService,
    private readonly brainDump: BrainDumpService,
    private readonly notes: NotesService,
    private readonly areas: LifeAreasService,
    private readonly ledger: GameLedgerService,
  ) {}

  async day(userId: string, asked?: string) {
    if (asked) noonOf(asked);
    const tz = await this.tzOf(userId);
    const today = localDayKey(new Date(), tz);
    const date = asked ?? today;
    const [open, commitments, names] = await Promise.all([
      this.openTasks(),
      this.routine.commitmentsBetween(userId, date, date),
      this.projectNames(),
    ]);
    const dueOn = (task: TaskRecord) => deadlineDayKey(task.deadline, tz);
    const view = (task: TaskRecord) => this.taskView(task, names, tz);
    const base = {
      dia: date,
      compromissos: commitments.map(({ name, startMinute, durationMinutes }) => ({
        nome: name,
        inicio: clockOf(startMinute),
        fim: clockOf(startMinute + durationMinutes),
      })),
      vencemNoDia: open.filter((task) => dueOn(task) === date).map(view),
    };
    if (date !== today) return base;
    const late = open.filter((task) => (dueOn(task) ?? today) < today);
    const { top } = await this.plans.getPlan({ userId, date, tzOffsetMinutes: tz });
    return {
      ...base,
      totalDeAtrasadas: late.length,
      atrasadas: late.slice(0, ASSISTANT_LIMITS.tasks).map(view),
      porOndeComecar: top.map(({ task, reasons }) => ({ nome: task.name, porque: reasons })),
    };
  }

  async findTasks(userId: string, { text, project, state }: TaskSearch) {
    const [names, chosen, tz] = await Promise.all([
      this.projectNames(),
      project ? this.projectNamed(project) : null,
      this.tzOf(userId),
    ]);
    const where = chosen ? { projectId: chosen.id } : {};
    const finished = {
      abertas: { concluded: false, done: false },
      concluidas: { concluded: true },
      todas: {},
    };
    const all = await this.find({ ...where, ...finished[state] });
    // das concluídas interessa a última, não a de prazo mais antigo
    if (state === 'concluidas') all.reverse();
    const matches = matcher(text);
    const found = all.filter(
      (task) =>
        // a que espera por alguém está fora do mural, mas continua por fazer
        (state !== 'abertas' || !task.shelf || task.shelf === 'waiting') &&
        matches(`${task.name} ${task.description ?? ''}`),
    );
    return {
      total: found.length,
      tarefas: found.slice(0, ASSISTANT_LIMITS.tasks).map((task) => ({
        ...this.taskView(task, names, tz),
        concluida: Boolean(task.isConcluded),
      })),
    };
  }

  /** `tracks`: a trilha da Academia de cada projeto, pelo id dele. */
  async projectList(tracks: ReadonlyMap<string, object> = new Map()) {
    const [projects, open] = await Promise.all([this.projects.find(), this.openTasks()]);
    return projects.map(({ id, name, status }) => ({
      nome: name,
      situacao: PROJECT_STATE[status] ?? status,
      tarefasAbertas: open.filter(({ project }) => String(project) === id).length,
      ...(tracks.has(id) ? { trilha: tracks.get(id) } : {}),
    }));
  }

  /** Nasce como o criado na Biblioteca: sem objetivo, etapas nem ondas, que a pessoa preenche no app. */
  async createProject(userId: string, { name, description, start, deadline, area }: NewProject) {
    const from = start ?? localDayKey(new Date(), await this.tzOf(userId));
    refuseBackwards(from, deadline);
    refuseRepeated(await this.projects.find(), name);
    const chosen = area ? pick(await this.areas.list(userId), area, 'área') : null;
    const created = await this.projects.create({
      name,
      description: description ?? '',
      color: PROJECT_COLOR,
      startDate: new Date(from),
      deadline: new Date(deadline),
      plannedHours: 0,
      status: 'pending',
      ...(chosen ? { areaId: chosen.id } : {}),
    });
    return {
      id: created.id,
      criado: created.name,
      inicio: from,
      prazo: deadline,
      area: chosen?.name ?? null,
    };
  }

  async updateProject(userId: string, current: string, changes: ProjectChanges) {
    const { name, description, start, deadline, state, area } = changes;
    const [projects, areas] = await Promise.all([this.projects.find(), this.areas.list(userId)]);
    const project = pick(projects, current, 'projeto');
    if (project.kind === 'routine') {
      throw new BadRequestException('O Cotidiano é o projeto padrão das tarefas avulsas e não muda.');
    }
    if (name !== undefined) {
      refuseRepeated(
        projects.filter(({ id }) => id !== project.id),
        name,
      );
    }
    if (start || deadline) {
      refuseBackwards(
        start ?? calendarDay(project.startDate),
        deadline ?? calendarDay(project.deadline),
      );
    }
    const patch: ProjectPatch = {
      ...(name !== undefined ? { name } : {}),
      ...(description !== undefined ? { description } : {}),
      ...(start ? { startDate: new Date(start) } : {}),
      ...(deadline ? { deadline: new Date(deadline) } : {}),
      ...(state ? { status: OPEN_STATES[state] } : {}),
      ...(area !== undefined ? { areaId: area ? pick(areas, area, 'área').id : null } : {}),
    };
    if (!Object.keys(patch).length) throw new BadRequestException('Diga o que mudar.');
    const saved = await this.projects.update(project.id, patch);
    if (!saved) throw new NotFoundException('Este projeto não existe mais.');
    return {
      mudado: {
        nome: saved.name,
        descricao: saved.description,
        inicio: calendarDay(saved.startDate),
        prazo: calendarDay(saved.deadline),
        situacao: PROJECT_STATE[saved.status] ?? saved.status,
        area: areas.find(({ id }) => id === saved.areaId)?.name ?? null,
      },
    };
  }

  async readTask(userId: string, id: string) {
    const [task, names, tz] = await Promise.all([
      this.taskById(id),
      this.projectNames(),
      this.tzOf(userId),
    ]);
    return {
      ...this.taskView(task, names, tz),
      descricao: task.description ?? '',
      concluida: Boolean(task.isConcluded),
    };
  }

  /** O projeto pelo nome e as tarefas dele, para ligar o estudo ao que já existe. Hábito não é capítulo. */
  async projectWithTasks(name: string) {
    const project = await this.projectNamed(name);
    const tasks = (await this.tasks.find({ projectId: project.id })).filter(
      (task) => !isSeriesTemplate(task) && !task.parentRecurringId,
    );
    return { project, tasks: tasks.map((task) => ({ id: task.id, name: task.name })) };
  }

  /** Recusa antes de criar qualquer coisa: o dia que não existe só apareceria no meio do caminho. */
  checkDays(days: (string | undefined)[]): void {
    for (const day of days) if (day) noonOf(day);
  }

  async createTask(
    userId: string,
    { name, description, day, project, priority, checklist, minutes }: NewTask,
  ) {
    const tz = await this.tzOf(userId);
    const deadline = day ? this.deadlineOf(day, tz) : null;
    const home = project ? await this.projectNamed(project) : await ensureRoutineProject(this.projects);
    const created = await this.taskWriter.create({
      name,
      description,
      deadline,
      ...(checklist?.length ? { checklist: checklistOf(checklist) } : {}),
      project: home.id,
      priority: priority ?? 2,
      difficult: 2,
      pomodorosPlanned: minutes ? Math.max(1, Math.round(minutes / 25)) : 1,
      ...(minutes ? pertOf(minutes) : {}),
      kind: 'quest',
      status: 'todo',
      recurrency: 'no-recurrence',
    });
    return { criada: created.name, projeto: home.name, prazo: day ?? null };
  }

  async updateTask(userId: string, id: string, changes: TaskChanges) {
    const { name, description, day, project, priority, checklist } = changes;
    const [task, tz] = await Promise.all([this.taskById(id), this.tzOf(userId)]);
    const patch = {
      ...(name !== undefined ? { name } : {}),
      ...(description !== undefined ? { description } : {}),
      ...(day !== undefined ? { deadline: day ? this.deadlineOf(day, tz) : null } : {}),
      ...(project ? { project: (await this.projectNamed(project)).id } : {}),
      ...(priority !== undefined ? { priority } : {}),
      ...(checklist ? { checklist: checklistOf(checklist, task.checklist) } : {}),
    };
    if (!Object.keys(patch).length) throw new BadRequestException('Diga o que mudar.');
    await this.taskEditor.update(task.id, patch);
    return { mudada: await this.readTask(userId, task.id) };
  }

  async deleteTask(id: string) {
    const task = await this.taskById(id);
    // apagar uma ocorrência pararia a série: isso se decide na tela do hábito
    if (task.parentRecurringId || task.recurringRule) {
      throw new BadRequestException('É um hábito: apague no app.');
    }
    await this.taskEditor.remove(task.id);
    return { apagada: task.name, recuperavel: `Fica ${TRASH_DAYS} dias na lixeira do app.` };
  }

  async dumps(userId: string) {
    const { items, counts } = await this.brainDump.list(userId, 'inbox');
    return {
      total: counts.inbox,
      pensamentos: items.map(({ text, createdAt }) => ({ texto: text, quando: createdAt })),
    };
  }

  async dump(userId: string, text: string) {
    await this.brainDump.create(userId, { text });
    return { guardado: text };
  }

  async createNote(userId: string, { title, body, area, isPrivate }: NewNote) {
    const chosen = area ? pick(await this.areas.list(userId), area, 'área') : null;
    const { note } = await this.notes.save(userId, randomUUID(), {
      title: title.trim(),
      body,
      isPrivate,
      areaId: chosen?.id ?? null,
      base: 0,
      editor: EDITOR,
      at: new Date().toISOString(),
    });
    return { criada: note.title || note.body.split('\n')[0], area: chosen?.name ?? null };
  }

  async findNotes(userId: string, text?: string) {
    const matches = matcher(text);
    const found = (await this.notes.shareable(userId)).filter(({ title, body }) =>
      matches(`${title} ${body}`),
    );
    return {
      total: found.length,
      notas: found.slice(0, ASSISTANT_LIMITS.notes).map(({ id, title, body, updatedAt }) => ({
        id,
        titulo: title,
        comeco: body.slice(0, ASSISTANT_LIMITS.preview),
        mudou: updatedAt,
      })),
    };
  }

  /** A particular responde como a que não existe: nem disso o Claude fica sabendo. */
  async readNote(userId: string, id: string) {
    const note = (await this.notes.shareable(userId)).find((one) => one.id === id);
    if (!note) throw new NotFoundException('Esta nota não existe mais.');
    return { titulo: note.title, texto: note.body, mudou: note.updatedAt };
  }

  private async taskById(id: string): Promise<TaskRecord> {
    const task = await this.tasks.findById(id);
    if (!task || isSeriesTemplate(task)) throw new NotFoundException('Esta tarefa não existe mais.');
    return task;
  }

  private deadlineOf(day: string, tz: number): Date {
    return new Date(noonOf(day).getTime() + tz * MINUTE_MS);
  }

  private openTasks(): Promise<TaskRecord[]> {
    return this.find({ concluded: false, done: false, shelved: false });
  }

  /** O modelo de um hábito não é uma tarefa por fazer: só as ocorrências dele são. */
  private async find(criteria: TaskCriteria): Promise<TaskRecord[]> {
    return (await this.tasks.find(criteria))
      .filter((task) => !isSeriesTemplate(task))
      .sort((a, b) => dueTime(a) - dueTime(b) || (b.priority ?? 0) - (a.priority ?? 0));
  }

  private taskView(task: TaskRecord, names: Map<string, string>, tz: number) {
    return {
      id: task.id,
      nome: task.name,
      projeto: names.get(String(task.project)) ?? null,
      prazo: deadlineDayKey(task.deadline, tz),
      prioridade: task.priority ?? null,
      ...(task.waiting ? { esperandoPor: task.waiting.for } : {}),
      ...(task.description ? { descricao: task.description.slice(0, ASSISTANT_LIMITS.preview) } : {}),
      ...(task.checklist?.length
        ? {
            checklist: task.checklist.map((entry) =>
              typeof entry === 'string'
                ? { item: entry, done: false }
                : { item: entry.item, done: entry.completed },
            ),
          }
        : {}),
    };
  }

  private async projectNames(): Promise<Map<string, string>> {
    return new Map((await this.projects.find()).map(({ id, name }) => [id, name]));
  }

  private async projectNamed(name: string): Promise<ProjectRecord> {
    return pick(await this.projects.find(), name, 'projeto');
  }

  /** O fuso do aparelho da pessoa, que o app guarda ao abrir. */
  private async tzOf(userId: string): Promise<number> {
    return normalizeTzOffset((await this.ledger.getState(userId)).tzOffsetMinutes);
  }
}
