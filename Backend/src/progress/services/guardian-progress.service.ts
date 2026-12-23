import { Injectable } from '@nestjs/common';
import { TaskRepository } from '../../tasks/repositories/task.repository';
import { ESTIMATED_START } from '../rules/fusion.util';
import type { LinkKind } from '../rules/link.util';
import type { ProgressSource } from '../rules/progress-sources';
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

/** Um arquivo em que o Guardião conta palavras. */
export interface DocumentView {
  path: string;
  taskId: string;
}

export interface WritingSpan {
  taskId: string;
  startedAt: string;
  endedAt: string;
  newWords: number;
}

/** Menos que isto é correção, não uma sessão de escrita. */
const MIN_NEW_WORDS = 20;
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

  /** Os programas, pastas e sites que o cliente deve reconhecer; vazio com a fonte desligada. */
  workLinks(userId: string): Promise<WorkLinkView[]> {
    return this.targets(userId, 'guardian', ['app', 'folder', 'site'] as const);
  }

  /** Os arquivos em que o cliente conta palavras. Endereço da web fica de fora: ele só lê o que está no computador. */
  async documents(userId: string): Promise<DocumentView[]> {
    const links = await this.targets(userId, 'document', ['document'] as const);
    return links
      .filter((link) => !link.value.includes('://'))
      .map(({ value, taskId }) => ({ path: value, taskId }));
  }

  /**
   * O mesmo alvo em várias tarefas abertas vale para a única em andamento; sem uma só, fica de fora em vez de adivinhar.
   */
  private async targets<K extends LinkKind>(
    userId: string,
    source: ProgressSource,
    kinds: readonly K[],
  ): Promise<Array<{ kind: K; value: string; taskId: string }>> {
    if (!(await this.suggestions.sourceOn(userId, source))) return [];
    const links = await this.links.ofKinds(userId, kinds);
    if (!links.length) return [];
    const open = new Map(
      (await this.tasks.find({ ids: links.map((l) => l.taskId), concluded: false }))
        .filter((task) => task.status !== 'done' && !task.shelf)
        .map((task) => [task.id, task]),
    );
    const byTarget = new Map<string, Array<{ kind: K; value: string; taskId: string }>>();
    for (const { kind, value, taskId } of links) {
      if (!open.has(taskId)) continue;
      const key = `${kind}:${value.toLowerCase()}`;
      byTarget.set(key, [...(byTarget.get(key) ?? []), { kind, value, taskId }]);
    }
    return [...byTarget.values()].flatMap((group) => {
      if (group.length === 1) return group;
      const doing = group.filter((link) => open.get(link.taskId)?.status === 'doing');
      return doing.length === 1 ? doing : [];
    });
  }

  /** Palavras novas num arquivo vinculado. O começo é estimado pelo cliente a partir do primeiro salvamento. */
  async recordWriting(
    userId: string,
    writing: WritingSpan,
    now: Date = new Date(),
  ): Promise<{ suggested: boolean }> {
    if (writing.newWords < MIN_NEW_WORDS) return { suggested: false };
    const suggested = await this.suggestions.proposeGrowing(
      userId,
      {
        kind: 'session',
        source: 'document',
        taskId: writing.taskId,
        startedAt: new Date(writing.startedAt),
        endedAt: new Date(writing.endedAt),
        // do começo só há estimativa; certo mesmo é o último salvamento
        observedFrom: new Date(writing.endedAt),
        confidence: 0.6,
        reason: `${writing.newWords} palavras novas no documento vinculado${ESTIMATED_START}`,
      },
      now,
    );
    return { suggested };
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
