import { Injectable } from '@nestjs/common';
import type { StudySessionSummary } from '../../shared/events';
import type { TaskRecord } from '../../tasks/domain/task.types';
import { TaskRepository } from '../../tasks/repositories/task.repository';
import { SuggestionsService } from './suggestions.service';

const MIN_SUGGESTION_MINUTES = 5;

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length >= 4);
}

function pickStudyTask(
  openTasks: readonly TaskRecord[],
  session: StudySessionSummary,
): { task: TaskRecord; confidence: number } | null {
  if (!openTasks.length) return null;

  const keywords = new Set([...tokenize(session.moduleTitle), ...tokenize(session.trackTitle)]);

  let bestMatch: { task: TaskRecord; hits: number } | null = null;
  for (const task of openTasks) {
    const words = tokenize(`${task.name} ${task.description ?? ''}`);
    const hits = words.filter((w) => keywords.has(w)).length;
    if (hits > 0 && (!bestMatch || hits > bestMatch.hits)) {
      bestMatch = { task, hits };
    }
  }
  if (bestMatch) return { task: bestMatch.task, confidence: 0.85 };

  if (openTasks.length === 1) {
    return { task: openTasks[0], confidence: 0.75 };
  }

  const doing = openTasks.find((task) => task.status === 'doing');
  if (doing) return { task: doing, confidence: 0.65 };

  return null;
}

/**
 * Academia dos Sábios como fonte `'study'` de sugestões de progresso (Fase 18, Fatia 4, ADR-024).
 * Só propõe sessões quando a trilha está vinculada a um projeto e a pessoa ligou a fonte `'study'`.
 */
@Injectable()
export class StudyProgressService {
  constructor(
    private readonly suggestions: SuggestionsService,
    private readonly tasks: TaskRepository,
  ) {}

  async handle(userId: string, session: StudySessionSummary, now: Date = new Date()): Promise<void> {
    // no projeto de estudo a Academia já pôs o tempo na tarefa
    if (!session.projectId || session.inProject) return;
    if (session.durationMinutes < MIN_SUGGESTION_MINUTES) return;
    if (!(await this.suggestions.sourceOn(userId, 'study'))) return;

    const openTasks = await this.tasks.find({
      projectId: session.projectId,
      concluded: false,
    });
    const picked = pickStudyTask(openTasks, session);
    if (!picked) return;

    await this.suggestions.propose(
      userId,
      {
        kind: 'session',
        source: 'study',
        evidenceKey: `study:session:${session.sessionId}`,
        taskId: picked.task.id,
        startedAt: new Date(session.startedAt),
        endedAt: new Date(session.endedAt),
        confidence: picked.confidence,
        reason: `Sessão na Academia dos Sábios: “${session.moduleTitle}” (${session.durationMinutes} min)`,
      },
      now,
    );
  }
}
