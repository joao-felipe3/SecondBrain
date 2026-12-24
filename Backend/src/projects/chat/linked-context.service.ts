import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { CyclePlanService } from '../../mirror/services/cycle-plan.service';
import { normalizeLinkValue } from '../../progress/rules/link.util';
import { TaskLink } from '../../progress/schemas/task-link.schema';
import { userIdOr } from '../../shared/user/default-user';
import type { TaskRecord } from '../../tasks/domain/task.types';
import { TaskRepository } from '../../tasks/repositories/task.repository';
import { TaskDependency, TaskDependencyDocument } from '../../tasks/schemas/task-dependency.schema';
import type { ProjectRecord } from '../domain/project.types';
import { ProjectRepository } from '../repositories/project.repository';
import {
  SHARED_PLACES,
  describeLinks,
  linkedProjects,
  type LinkSources,
  type LinkedItem,
  type SharedPlace,
} from './linked-context.util';

/** Lê as ligações que já existem no app; não há um grafo guardado à parte, que envelheceria (ADR-037). */
@Injectable()
export class LinkedContextService {
  constructor(
    private readonly tasks: TaskRepository,
    private readonly projects: ProjectRepository,
    private readonly cyclePlans: CyclePlanService,
    @InjectModel(TaskDependency.name) private readonly dependencies: Model<TaskDependencyDocument>,
    @InjectModel(TaskLink.name) private readonly links: Model<TaskLink>,
  ) {}

  async forQuestion(
    userId: string,
    projectId: string,
    question: string,
    now: Date = new Date(),
  ): Promise<LinkedItem[]> {
    const mine = ownedBy(userId);
    const [allProjects, allTasks, plan] = await Promise.all([
      this.projects.find(),
      this.tasks.find({ projectId }),
      this.cyclePlans.projectsOf(userId, now),
    ]);
    const projects = allProjects.filter(mine);
    const project = projects.find(({ id }) => id === projectId);
    if (!project) return [];
    const tasks = allTasks.filter(mine);
    const ids = tasks.map(({ id }) => id);

    const [found, shared] = await Promise.all([
      this.dependencies
        .find({ $or: [{ taskId: { $in: ids } }, { dependsOnTaskId: { $in: ids } }] })
        .select('taskId dependsOnTaskId reason')
        .lean(),
      this.sharedPlaces(userId, project, ids),
    ]);
    const dependencies = found.map(({ taskId, dependsOnTaskId, reason }) => ({
      taskId: String(taskId),
      dependsOnTaskId: String(dependsOnTaskId),
      reason,
    }));
    const own = new Set(ids);
    const ends = dependencies.flatMap(({ taskId, dependsOnTaskId }) => [taskId, dependsOnTaskId]);
    const elsewhere = [...new Set([...ends, ...shared.map(({ taskId }) => taskId)])];
    const outside = await this.findMine(
      userId,
      elsewhere.filter((id) => !own.has(id)),
    );

    const projectOf = new Map(outside.map((task) => [task.id, task.project]));
    const sources: LinkSources = {
      question,
      project,
      projects,
      tasks,
      outside,
      dependencies,
      plan,
      places: [
        ...sameRepo(project, projects),
        ...shared.flatMap(({ taskId, place }) => {
          const from = projectOf.get(taskId);
          return from ? [{ projectId: from, place }] : [];
        }),
      ],
    };
    const linked = linkedProjects(sources).map((link) => link.project.id);
    const open = linked.length ? await this.tasks.find({ projectIds: linked, concluded: false }) : [];
    return describeLinks(sources, open.filter(mine));
  }

  private async findMine(userId: string, ids: string[]): Promise<TaskRecord[]> {
    return ids.length ? (await this.tasks.find({ ids })).filter(ownedBy(userId)) : [];
  }

  /** As tarefas de outros lugares do app feitas no mesmo repositório, pasta ou documento que as deste projeto. */
  private async sharedPlaces(
    userId: string,
    project: ProjectRecord,
    ids: string[],
  ): Promise<Array<{ taskId: string; place: SharedPlace }>> {
    const kinds = { userId: { $eq: userId }, kind: { $in: [...SHARED_PLACES] } };
    const own = await this.links
      .find({ ...kinds, taskId: { $in: ids } })
      .select('kind value')
      .lean();
    const repo = repoOf(project);
    const keys = new Set(own.map(({ kind, value }) => `${kind}:${value}`));
    if (repo) keys.add(`repo:${repo}`);
    if (!keys.size) return [];
    const others = await this.links
      .find({
        ...kinds,
        taskId: { $nin: ids },
        value: { $in: [...own.map(({ value }) => value), ...(repo ? [repo] : [])] },
      })
      .select('kind value taskId')
      .lean();
    return others
      .filter(({ kind, value }) => keys.has(`${kind}:${value}`))
      .map(({ taskId, kind }) => ({ taskId, place: kind as SharedPlace }));
  }
}

/** Tarefa ou projeto antigo, sem dono gravado, é do usuário padrão. */
const ownedBy =
  (userId: string) =>
  (row: { userId?: string }): boolean =>
    userIdOr(row.userId) === userId;

const repoOf = ({ githubRepo }: ProjectRecord): string | null =>
  githubRepo ? normalizeLinkValue('repo', githubRepo) : null;

function sameRepo(project: ProjectRecord, projects: ProjectRecord[]): LinkSources['places'] {
  const repo = repoOf(project);
  if (!repo) return [];
  return projects
    .filter((other) => repoOf(other) === repo)
    .map(({ id }) => ({ projectId: id, place: 'repo' as const }));
}
