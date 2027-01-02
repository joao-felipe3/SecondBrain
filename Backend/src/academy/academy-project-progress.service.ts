import { ConflictException, Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Types, type Model } from 'mongoose';
import { PomodoroService } from '../pomodoro/pomodoro.service';
import { ProjectRepository } from '../projects/repositories/project.repository';
import {
  ProjectProgress,
  type ProjectProgressDocument,
} from '../projects/schemas/project-progress.schema';
import { ProjectStatsService } from '../projects/services/execution';
import { SettingsService } from '../settings/settings.service';
import type { StudySessionSummary } from '../shared/events';
import { openChecklistReason } from '../tasks/domain/completion-rule';
import type { TaskRecord } from '../tasks/domain/task.types';
import { TaskRepository } from '../tasks/repositories/task.repository';
import { TasksCompletionService } from '../tasks/services/workflow';
import type { UpdateStudyModuleDto } from './academy.dto';
import { pomodorosFor } from './academy-project.rules';
import type { ModuleLink } from './academy.rules';
import { AcademyService, type StudyTrackResponse } from './academy.service';
import { StudySession, type StudySessionDocument } from './study-session.schema';

const MINUTE_MS = 60_000;

/**
 * Progresso e tempo num lugar só (Fase 18, itens 28 e 29): concluir o módulo conclui a tarefa, concluir a tarefa conclui o
 * módulo, e o estudo na Academia entra nas horas do projeto.
 */
@Injectable()
export class AcademyProjectProgressService {
  private readonly logger = new Logger(AcademyProjectProgressService.name);

  constructor(
    private readonly academy: AcademyService,
    private readonly tasks: TaskRepository,
    private readonly completion: TasksCompletionService,
    private readonly projects: ProjectRepository,
    private readonly stats: ProjectStatsService,
    private readonly pomodoro: PomodoroService,
    private readonly settings: SettingsService,
    @InjectModel(ProjectProgress.name) private readonly progress: Model<ProjectProgressDocument>,
    @InjectModel(StudySession.name) private readonly sessions: Model<StudySessionDocument>,
  ) {}

  // --- concluir e reabrir ---------------------------------------------------

  /** Muda o módulo e, se a situação mudou, a tarefa ligada a ele. */
  async updateModule(
    userId: string,
    trackId: string,
    moduleId: string,
    dto: UpdateStudyModuleDto,
  ): Promise<StudyTrackResponse> {
    const before = (await this.academy.getById(userId, trackId)).modules.find(
      (mod) => mod.id === moduleId,
    );
    const link = before?.link;
    const wasDone = before?.status === 'completed';
    const done = dto.status === undefined ? wasDone : dto.status === 'completed';
    if (!link || done === wasDone) return this.academy.updateModule(userId, trackId, moduleId, dto);

    const tasks = await this.tasksOf(link);
    const pending = tasks.filter((task) => !task.isConcluded);
    if (done) this.assertCanConclude(pending);

    // o módulo vai primeiro: quando o aviso da tarefa chegar, ele já está como ela
    const track = await this.academy.updateModule(userId, trackId, moduleId, dto);
    try {
      if (done) for (const task of pending) await this.completion.markAsConcluded(task.id);
      else if (!pending.length) await this.reopenLast(tasks);
    } catch (error) {
      await this.academy.updateModule(userId, trackId, moduleId, { status: before.status });
      throw error;
    }
    return track;
  }

  /** A tarefa exige o checklist completo, e pela Academia também: nada é marcado sozinho. */
  private assertCanConclude(tasks: readonly TaskRecord[]): void {
    const blocked = tasks.find((task) => openChecklistReason(task));
    if (!blocked) return;
    const steps = blocked.checklist ?? [];
    const open = steps.filter((entry) => typeof entry === 'string' || !entry.completed).length;
    const left = open === 1 ? 'um passo aberto' : `${open} passos abertos`;
    throw new ConflictException(
      `A tarefa “${blocked.name}” ainda tem ${left} no checklist. Marque lá e conclua de novo.`,
    );
  }

  /** Num pacote com várias tarefas, volta a concluída por último: o pacote já fica com o que fazer. */
  private async reopenLast(tasks: readonly TaskRecord[]): Promise<void> {
    const [last] = [...tasks].sort(
      (a, b) => (b.statusUpdatedAt?.getTime() ?? 0) - (a.statusUpdatedAt?.getTime() ?? 0),
    );
    if (last) await this.completion.reopen(last.id);
  }

  /** Uma tarefa foi concluída ou reaberta no mural. O pacote conclui quando não sobra tarefa aberta nele. */
  async onTaskChanged(taskId: string): Promise<void> {
    const task = await this.tasks.findById(taskId);
    if (!task) return;
    await this.academy.followProject({ taskId, packageId: null }, task.isConcluded);
    const packageId = task.parentWbsNodeId;
    if (!packageId) return;
    const open = await this.tasks.count({ parentWbsNodeId: packageId, concluded: false });
    await this.academy.followProject({ taskId: null, packageId }, open === 0);
  }

  private async tasksOf(link: ModuleLink): Promise<TaskRecord[]> {
    if (link.packageId) return this.tasks.find({ parentWbsNodeId: link.packageId });
    const task = link.taskId ? await this.tasks.findById(link.taskId) : null;
    return task ? [task] : [];
  }

  // --- tempo ----------------------------------------------------------------

  /**
   * O estudo entra no projeto uma vez só: na tarefa aberta do módulo, pulando o que o pomodoro já contou, ou direto nas
   * horas do projeto quando não há tarefa. Uma falha devolve a sessão para ser contada de novo.
   */
  async countSession(userId: string, study: StudySessionSummary): Promise<void> {
    if (!study.inProject || !study.projectId) return;
    if (!(await this.projects.exists(study.projectId))) return;
    const claimed = await this.sessions.findOneAndUpdate(
      { _id: study.sessionId, countedMinutes: null },
      { $set: { countedMinutes: 0 } },
    );
    if (!claimed) return;
    try {
      const minutes = await this.countIn(userId, study, study.projectId);
      await this.sessions.updateOne({ _id: study.sessionId }, { $set: { countedMinutes: minutes } });
    } catch (error) {
      await this.sessions.updateOne({ _id: study.sessionId }, { $set: { countedMinutes: null } });
      throw error;
    }
  }

  private async countIn(userId: string, study: StudySessionSummary, projectId: string): Promise<number> {
    const endedAt = new Date(study.endedAt);
    const startedAt = new Date(endedAt.getTime() - study.durationMinutes * MINUTE_MS);
    const track = await this.academy.getById(userId, study.trackId);
    const link = track.modules.find((mod) => mod.id === study.moduleId)?.link ?? null;
    const task = link ? await this.taskFor(link) : null;

    if (!task) {
      const minutes = await this.pomodoro.freeMinutes(userId, startedAt, endedAt);
      if (minutes > 0) await this.addHours(projectId, minutes / 60, endedAt, link?.packageId, study);
      return minutes;
    }

    const { seconds, sessionIds } = await this.pomodoro.recordTracked(userId, {
      taskId: task.id,
      startedAt,
      endedAt,
      rewarded: true,
    });
    const minutes = Math.round(seconds / 60);
    // a tarefa concluída já deu as horas planejadas como feitas
    if (!minutes || task.isConcluded) return minutes;
    try {
      const [focusMinutes, before] = await Promise.all([
        this.settings.getSettings(userId).then(({ pomodoroFocusMin }) => pomodoroFocusMin || 25),
        this.countedBefore(userId, study),
      ]);
      for (let i = pomodorosFor(before, minutes, focusMinutes); i > 0; i -= 1) {
        await this.completion.incrementPomodorosDid(task.id);
      }
    } catch (error) {
      this.logger.warn(`Estudo devolvido para contar de novo: ${(error as Error)?.message}`);
      await this.pomodoro.removeTracked(userId, sessionIds);
      throw error;
    }
    return minutes;
  }

  /** A tarefa do módulo; num pacote, a que está em andamento ou a primeira aberta. */
  private async taskFor(link: ModuleLink): Promise<TaskRecord | null> {
    const tasks = await this.tasksOf(link);
    if (link.taskId) return tasks[0] ?? null;
    const open = tasks
      .filter((task) => !task.isConcluded)
      .sort((a, b) => (a.kanbanOrder ?? 0) - (b.kanbanOrder ?? 0));
    return open.find((task) => task.status === 'doing') ?? open[0] ?? null;
  }

  private async countedBefore(userId: string, study: StudySessionSummary): Promise<number> {
    const rows = await this.sessions
      .find({
        userId: { $eq: userId },
        trackId: { $eq: study.trackId },
        moduleId: { $eq: study.moduleId },
        _id: { $ne: study.sessionId },
      })
      .select({ countedMinutes: 1 })
      .lean();
    return rows.reduce((sum, row) => sum + (row.countedMinutes ?? 0), 0);
  }

  private async addHours(
    projectId: string,
    hours: number,
    date: Date,
    packageId: string | null | undefined,
    study: StudySessionSummary,
  ): Promise<void> {
    await this.progress.create({
      projectId: new Types.ObjectId(projectId),
      date,
      completedHours: hours,
      plannedValue: hours,
      source: 'academy',
      ...(packageId ? { wbsNodeId: packageId } : {}),
      note: `Academia: ${study.moduleTitle}`.slice(0, 200),
    });
    await this.stats.incrementHoursWorked(projectId, hours);
  }
}
