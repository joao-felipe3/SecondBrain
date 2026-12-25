import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { BrainDumpService } from '../cognitive/services/brain-dump.service';
import { localDayKey, normalizeTzOffset } from '../gamification/rules/game-days.util';
import { GameLedgerService } from '../gamification/services/game-ledger.service';
import { LifeAreasService } from '../life-areas/life-areas.service';
import { NOTE_LIMITS } from '../notes/note.schema';
import { NotesService } from '../notes/notes.service';
import type { ProjectRecord } from '../projects/domain/project.types';
import { ensureRoutineProject } from '../projects/domain/routine-project';
import { ProjectRepository } from '../projects/repositories/project.repository';
import { DayPlanService } from '../projects/services/planning/day-plan.service';
import { deadlineDayKey } from '../projects/services/planning/day-plan.util';
import { RoutineService } from '../routine/routine.service';
import type { TaskRecord } from '../tasks/domain/task.types';
import { TaskRepository, type TaskCriteria } from '../tasks/repositories/task.repository';
import { isSeriesTemplate } from '../tasks/services/workflow/utils/habit-series.utils';
import { TasksService } from '../tasks/tasks.service';

export const ASSISTANT_LIMITS = {
  taskName: 140,
  description: 2000,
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
}
export interface NewNote {
  title: string;
  body: string;
  area?: string;
  isPrivate: boolean;
}

const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

/** Todas as palavras, sem ligar para acento nem maiúscula. */
function matcher(query = '') {
  const words = plain(query).split(/\s+/).filter(Boolean);
  return (text: string) => {
    const where = plain(text);
    return words.every((word) => where.includes(word));
  };
}

const two = (value: number) => String(value).padStart(2, '0');
const clock = (minute: number) => `${two(Math.floor(minute / 60) % 24)}:${two(minute % 60)}`;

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

/** Pelo nome igual ou, sem ele, pelo único que o contém. Na dúvida, diz quais existem em vez de escolher. */
function pick<T extends { name: string }>(items: T[], name: string, what: string): T {
  const wanted = plain(name);
  const exact = items.filter((item) => plain(item.name) === wanted);
  const found = exact.length
    ? exact
    : items.filter((item) => wanted && plain(item.name).includes(wanted));
  if (found.length === 1) return found[0];
  const names = (found.length ? found : items).map((item) => item.name).join(', ');
  throw new BadRequestException(
    found.length
      ? `"${name}" serve para mais de um nome de ${what}: ${names}.`
      : `Nenhum nome de ${what} parecido com "${name}". Existem: ${names}.`,
  );
}

/** O que o Claude consulta e cria (ADR-040). Não há aqui nada que apague, conclua ou mude o que já existe. */
@Injectable()
export class AssistantService {
  constructor(
    private readonly tasks: TaskRepository,
    private readonly taskWriter: TasksService,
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
        inicio: clock(startMinute),
        fim: clock(startMinute + durationMinutes),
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

  async projectList() {
    const [projects, open] = await Promise.all([this.projects.find(), this.openTasks()]);
    return projects.map(({ id, name, status }) => ({
      nome: name,
      situacao: status,
      tarefasAbertas: open.filter(({ project }) => String(project) === id).length,
    }));
  }

  async createTask(userId: string, { name, description, day, project, priority }: NewTask) {
    const tz = await this.tzOf(userId);
    const deadline = day ? new Date(noonOf(day).getTime() + tz * MINUTE_MS) : null;
    const home = project ? await this.projectNamed(project) : await ensureRoutineProject(this.projects);
    const created = await this.taskWriter.create({
      name,
      description,
      deadline,
      project: home.id,
      priority: priority ?? 2,
      difficult: 2,
      pomodorosPlanned: 1,
      kind: 'quest',
      status: 'todo',
      recurrency: 'no-recurrence',
    });
    return { criada: created.name, projeto: home.name, prazo: day ?? null };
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
      nome: task.name,
      projeto: names.get(String(task.project)) ?? null,
      prazo: deadlineDayKey(task.deadline, tz),
      prioridade: task.priority ?? null,
      ...(task.waiting ? { esperandoPor: task.waiting.for } : {}),
      ...(task.description ? { descricao: task.description.slice(0, ASSISTANT_LIMITS.preview) } : {}),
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
