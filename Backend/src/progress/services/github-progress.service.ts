import { Injectable } from '@nestjs/common';
import { ProjectRepository } from '../../projects/repositories/project.repository';
import type { GithubActivity } from '../../shared/events';
import type { TaskRecord } from '../../tasks/domain/task.types';
import { TaskRepository } from '../../tasks/repositories/task.repository';
import { ESTIMATED_START } from '../rules/fusion.util';
import { stepsCited, subjectOf, taskIdsIn, workBlocks } from '../rules/github.util';
import { normalizeLinkValue } from '../rules/link.util';
import { SuggestionsService } from './suggestions.service';
import { TaskLinksService } from './task-links.service';

interface Target {
  task: TaskRecord;
  /** O quanto se sabe que o trabalho é desta tarefa: id citado, branch vinculada ou só o repositório. */
  confidence: number;
}

type Push = Extract<GithubActivity, { kind: 'push' }>;
type Merge = Extract<GithubActivity, { kind: 'merge' }>;

/**
 * GitHub como fonte de progresso (Fase 15A, item 2). O Golpe Crítico da Fase 10 é outro caminho, só do `push`, e não
 * passa por aqui. Aceitar uma sugestão não gera outro golpe.
 */
@Injectable()
export class GithubProgressService {
  constructor(
    private readonly suggestions: SuggestionsService,
    private readonly links: TaskLinksService,
    private readonly tasks: TaskRepository,
    private readonly projects: ProjectRepository,
  ) {}

  async handle(userId: string, activity: GithubActivity, now: Date = new Date()): Promise<void> {
    if (!(await this.suggestions.sourceOn(userId, 'github'))) return;
    if (activity.kind === 'push') await this.push(userId, activity, now);
    else await this.merge(userId, activity, now);
  }

  private async push(userId: string, push: Push, now: Date): Promise<void> {
    const fallback = await this.linkedTarget(userId, push);
    const cited = await this.citedTasks(
      userId,
      push.repo,
      push.commits.map((c) => c.message).join('\n'),
    );
    const byTask = new Map<string, { target: Target; commits: Push['commits'] }>();
    for (const commit of push.commits) {
      const own = taskIdsIn(commit.message).flatMap((id) => cited.get(id) ?? []);
      const targets = own.length ? own.map((task) => ({ task, confidence: 0.9 })) : fallback;
      for (const target of targets) {
        const entry = byTask.get(target.task.id) ?? { target, commits: [] };
        entry.commits.push(commit);
        byTask.set(target.task.id, entry);
      }
    }

    for (const { target, commits } of byTask.values()) {
      const { task, confidence } = target;
      for (const commit of commits) {
        for (const step of stepsCited(task.checklist, commit.message)) {
          await this.suggestions.propose(
            userId,
            {
              kind: 'step',
              source: 'github',
              evidenceKey: `github:step:${task.id}:${commit.sha}:${step}`.slice(0, 300),
              taskId: task.id,
              step,
              occurredAt: new Date(commit.at),
              confidence,
              reason: `O commit “${subjectOf(commit.message)}” cita este passo`,
            },
            now,
          );
        }
      }
      if (push.forced) continue;
      for (const block of workBlocks(commits, now)) {
        const last = block.commits[block.commits.length - 1];
        const startedAt = await this.suggestions.afterLastSession(
          userId,
          'github',
          block.startedAt,
          block.endedAt,
        );
        const count = block.commits.length;
        await this.suggestions.propose(
          userId,
          {
            kind: 'session',
            source: 'github',
            evidenceKey: `github:time:${task.id}:${last.sha}`,
            taskId: task.id,
            startedAt,
            endedAt: block.endedAt,
            observedFrom: new Date(Math.max(startedAt.getTime(), Date.parse(block.commits[0].at))),
            confidence: confidence * (count > 1 ? 0.7 : 0.5),
            reason: `${count === 1 ? 'Commit' : `${count} commits, o último`} “${subjectOf(last.message)}”${ESTIMATED_START}`,
          },
          now,
        );
      }
    }
  }

  private async merge(userId: string, pull: Merge, now: Date): Promise<void> {
    const text = `${pull.branch}\n${pull.title}\n${pull.body}`;
    const cited = [...(await this.citedTasks(userId, pull.repo, text)).values()];
    const targets: Target[] = cited.length
      ? cited.map((task) => ({ task, confidence: 0.9 }))
      : (await this.linkedTarget(userId, pull)).filter((t) => t.confidence >= 0.8);
    const base = { source: 'github' as const, occurredAt: new Date(pull.mergedAt) };
    const key = `github:pr:${pull.repo}#${pull.number}`;
    const reason = `PR #${pull.number} aceito: “${subjectOf(pull.title)}”`;

    for (const { task, confidence } of targets) {
      const steps = stepsCited(task.checklist, `${pull.title}\n${pull.body}`);
      for (const step of steps) {
        await this.suggestions.propose(
          userId,
          {
            ...base,
            kind: 'step',
            step,
            taskId: task.id,
            evidenceKey: `${key}:${task.id}:${step}`.slice(0, 300),
            confidence,
            reason,
          },
          now,
        );
      }
      // o PR citou um passo: o resto da tarefa continua
      if (steps.length) continue;
      const open = (task.checklist ?? []).some((e) => typeof e !== 'string' && !e.completed);
      await this.suggestions.propose(
        userId,
        {
          ...base,
          kind: 'task',
          taskId: task.id,
          evidenceKey: `${key}:${task.id}`,
          confidence: open ? confidence * 0.6 : confidence,
          reason,
        },
        now,
      );
    }
  }

  /** Tarefas citadas pelo id, só as deste repositório (pelo projeto ou por um vínculo). */
  private async citedTasks(
    userId: string,
    repo: string,
    text: string,
  ): Promise<Map<string, TaskRecord>> {
    const ids = taskIdsIn(text);
    if (!ids.length) return new Map();
    const [found, links, projects] = await Promise.all([
      this.tasks.find({ ids, concluded: false }),
      this.links.toRepo(userId, repo),
      this.projects.find({}),
    ]);
    const linked = new Set(links.map((link) => link.taskId));
    const ofRepo = new Set(
      projects
        .filter((p) => p.githubRepo && normalizeLinkValue('repo', p.githubRepo) === repo)
        .map((p) => p.id),
    );
    return new Map(
      found
        .filter((task) => linked.has(task.id) || (task.project && ofRepo.has(String(task.project))))
        .map((task) => [task.id, task]),
    );
  }

  /**
   * Sem id no commit: o id na branch, a tarefa vinculada à branch ou, se for a única do repositório e quem fez for o
   * dono dele, a vinculada ao repositório inteiro. Com dúvida entre duas tarefas, não pergunta.
   */
  private async linkedTarget(
    userId: string,
    activity: Pick<GithubActivity, 'repo' | 'branch' | 'byOwner'>,
  ): Promise<Target[]> {
    const [inBranch] = (await this.citedTasks(userId, activity.repo, activity.branch)).values();
    if (inBranch) return [{ task: inBranch, confidence: 0.9 }];

    const links = await this.links.toRepo(userId, activity.repo);
    const open = new Map(
      (await this.tasks.find({ ids: links.map((l) => l.taskId), concluded: false })).map((t) => [
        t.id,
        t,
      ]),
    );
    const pick = (branch: string, confidence: number): Target[] | null => {
      const tasks = links.filter((l) => l.branch === branch).flatMap((l) => open.get(l.taskId) ?? []);
      if (!tasks.length) return null;
      return tasks.length === 1 ? [{ task: tasks[0], confidence }] : [];
    };
    const byBranch = activity.branch ? pick(activity.branch, 0.8) : null;
    if (byBranch) return byBranch;
    return (activity.byOwner && pick('', 0.6)) || [];
  }
}
