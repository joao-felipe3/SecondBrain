import { Injectable } from '@nestjs/common';
import { TaskRepository } from '../../tasks/repositories/task.repository';
import { SuggestionsService } from './suggestions.service';
import { TaskLinksService } from './task-links.service';

/** O que o Guardião procura na frente, só neste computador: ele devolve a tarefa, nunca o alvo. */
export interface WorkLinkView {
  kind: 'app' | 'folder' | 'site';
  value: string;
  taskId: string;
}

export interface WorkSpan {
  taskId: string;
  startedAt: string;
  endedAt: string;
  activeSeconds: number;
}

/** Menos da metade do período em uso: não dá para dizer que foi uma sessão de trabalho. */
const MIN_ACTIVE_SHARE = 0.5;
const MIN_ACTIVE_SECONDS = 5 * 60;

/** O Guardião do computador como fonte de progresso (Fase 15A, item 3). */
@Injectable()
export class GuardianProgressService {
  constructor(
    private readonly suggestions: SuggestionsService,
    private readonly links: TaskLinksService,
    private readonly tasks: TaskRepository,
  ) {}

  /**
   * Os vínculos que o cliente deve reconhecer; vazio com a fonte desligada. O mesmo alvo em várias tarefas vale para a
   * única em andamento; sem uma só, fica de fora em vez de adivinhar.
   */
  async workLinks(userId: string): Promise<WorkLinkView[]> {
    if (!(await this.suggestions.sourceOn(userId, 'guardian'))) return [];
    const links = await this.links.ofComputer(userId);
    if (!links.length) return [];
    const open = new Map(
      (await this.tasks.find({ ids: links.map((l) => l.taskId), concluded: false }))
        .filter((task) => task.status !== 'done' && !task.shelf)
        .map((task) => [task.id, task]),
    );
    const byTarget = new Map<string, WorkLinkView[]>();
    for (const link of links) {
      if (!open.has(link.taskId)) continue;
      const key = `${link.kind}:${link.value.toLowerCase()}`;
      byTarget.set(key, [...(byTarget.get(key) ?? []), link]);
    }
    return [...byTarget.values()].flatMap((group) => {
      if (group.length === 1) return group;
      const doing = group.filter((link) => open.get(link.taskId)?.status === 'doing');
      return doing.length === 1 ? doing : [];
    });
  }

  /** Um período de trabalho visto pelo Guardião. O mesmo período volta maior enquanto a pessoa continua nele. */
  async record(userId: string, span: WorkSpan, now: Date = new Date()): Promise<{ suggested: boolean }> {
    const startedAt = new Date(span.startedAt);
    const endedAt = new Date(span.endedAt);
    const rangeSeconds = (endedAt.getTime() - startedAt.getTime()) / 1000;
    const active = Math.min(span.activeSeconds, rangeSeconds);
    if (active < MIN_ACTIVE_SECONDS || active < rangeSeconds * MIN_ACTIVE_SHARE) {
      return { suggested: false };
    }
    const suggested = await this.suggestions.proposeGrowing(
      userId,
      {
        kind: 'session',
        source: 'guardian',
        taskId: span.taskId,
        startedAt,
        endedAt,
        confidence: 0.8,
        reason: `${Math.round(active / 60)} min de uso no que você vinculou à tarefa`,
      },
      now,
    );
    return { suggested };
  }
}
