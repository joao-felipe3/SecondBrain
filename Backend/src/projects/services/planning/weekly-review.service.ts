import { Injectable } from '@nestjs/common';
import { ProjectRepository } from '../../repositories/project.repository';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { PomodoroSession } from '../../../pomodoro/pomodoro-session.schema';

import { TaskRepository } from '../../../tasks/repositories/task.repository';
import { PaceService } from '../strategy/pace.service';
import { WeeklyReviewQueryDto } from '../../dto/day-plan.dto';
import { userIdOr } from '../../../shared/user/default-user';
import {
  ProjectRhythm,
  RetroProjectInfo,
  RetroSession,
  Retrospective,
  buildProjectRhythm,
  buildRetrospective,
  weekDays,
} from './weekly-retrospective.util';

const MAX_PROJECTS = 12;

export interface WeeklyReviewSummary {
  retrospective: Retrospective;
  /** Ritmo de cada projeto com meta: previsão de término e horas de foco desta semana contra a meta semanal. */
  projects: ProjectRhythm[];
}

interface ProjectRow {
  _id: unknown;
  name?: string;
  color?: string;
  kind?: string;
  status?: string;
}
interface TaskRow {
  _id: unknown;
  name?: string;
  project?: unknown;
  statusUpdatedAt?: Date;
}

const idOf = (value: unknown): string | undefined =>
  value === null || value === undefined || value === ''
    ? undefined
    : typeof value === 'string'
      ? value
      : (value as { toString(): string }).toString();

/** Retrospectiva da semana e ritmo dos projetos para a revisão semanal. */
@Injectable()
export class WeeklyReviewService {
  constructor(
    private readonly tasks: TaskRepository,
    private readonly projects: ProjectRepository,
    @InjectModel(PomodoroSession.name) private readonly sessionModel: Model<PomodoroSession>,
    private readonly pace: PaceService,
  ) {}

  async getSummary(query: WeeklyReviewQueryDto): Promise<WeeklyReviewSummary> {
    const tz = query.tzOffsetMinutes ?? 0;
    const days = weekDays(query.date);
    const toUtc = (key: string, plusDays = 0) => {
      const [y, m, d] = key.split('-').map(Number);
      return new Date(Date.UTC(y, m - 1, d + plusDays) + tz * 60_000); // meia-noite local do cliente
    };
    const start = toUtc(days[0]);
    const end = toUtc(query.date, 1);

    const [doneRows, sessionRows, projectRows] = await Promise.all([
      this.tasks.find({ finishedBetween: { from: start, to: end } }) as Promise<TaskRow[]>,
      this.sessionModel
        .find({ userId: userIdOr(query.userId), startedAt: { $gte: start, $lt: end } })
        .lean()
        .exec() as unknown as Promise<RetroSession[]>,
      this.projects.find() as Promise<ProjectRow[]>,
    ]);

    const projectInfo = new Map<string, RetroProjectInfo>(
      projectRows.map((p) => [String(p._id), { name: String(p.name ?? ''), color: p.color }]),
    );
    const taskProject = await this.projectsOfSessionTasks(sessionRows);

    const retrospective = buildRetrospective({
      tasks: doneRows.map((row) => ({
        id: String(row._id),
        name: String(row.name ?? ''),
        projectId: idOf(row.project),
        completedAt: row.statusUpdatedAt as Date,
      })),
      sessions: sessionRows,
      taskProject,
      projects: projectInfo,
      today: query.date,
      tzOffsetMinutes: tz,
    });

    const focusByProject = new Map(retrospective.byProject.map((p) => [p.projectId, p.focusMinutes]));
    const goalProjects = projectRows.filter((p) => p.kind !== 'routine').slice(0, MAX_PROJECTS);
    const paces = await Promise.allSettled(
      goalProjects.map((p) => this.pace.getOverview(String(p._id))),
    );

    const projects: ProjectRhythm[] = [];
    paces.forEach((result, index) => {
      if (result.status !== 'fulfilled') return; // projeto sem dados de ritmo: fica de fora
      const project = goalProjects[index];
      const forecast = result.value.forecast;
      const id = String(project._id);
      projects.push(
        buildProjectRhythm(
          {
            projectId: id,
            name: String(project.name ?? ''),
            color: project.color,
            status: forecast.status,
            deadline: forecast.deadline,
            remainingHours: forecast.remainingHours,
            weeklyPlanned: forecast.weeklyPlanned,
            weeklyActual: forecast.weeklyActual,
            requiredWeekly: forecast.requiredWeekly,
            finishAtActualPace: forecast.finishAtActualPace,
            slackWeeksActual: forecast.slackWeeksActual,
            currentWaveDelayDays: forecast.currentWave?.delayDays ?? null,
          },
          focusByProject.get(id) ?? 0,
        ),
      );
    });
    return { retrospective, projects };
  }

  private async projectsOfSessionTasks(
    sessions: RetroSession[],
  ): Promise<Map<string, string | undefined>> {
    const ids = [
      ...new Set(
        sessions
          .map((s) => s.taskId)
          .filter((id): id is string => Boolean(id) && Types.ObjectId.isValid(String(id))),
      ),
    ];
    const map = new Map<string, string | undefined>();
    if (!ids.length) return map;
    const rows: TaskRow[] = await this.tasks.find({ ids: ids.map(String) });
    for (const row of rows) map.set(String(row._id), idOf(row.project));
    return map;
  }
}
