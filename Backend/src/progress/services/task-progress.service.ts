import { Injectable, NotFoundException } from '@nestjs/common';
import { PomodoroService } from '../../pomodoro/pomodoro.service';
import { SettingsService } from '../../settings/settings.service';
import { TaskRepository } from '../../tasks/repositories/task.repository';
import type { LinkKind } from '../rules/link.util';
import { sourceName, type ProgressSource } from '../rules/progress-sources';
import { AutoRulesService } from './auto-rules.service';
import { CalendarProgressService, type BlockPlan } from './calendar-progress.service';
import { ProgressLearningService } from './progress-learning.service';
import { SuggestionsService } from './suggestions.service';
import { TaskLinksService, type TaskLinksView } from './task-links.service';

/** O que já é da tarefa e o que ainda espera a resposta da pessoa, sem misturar os dois (item 8). */
export interface ProgressEstimate {
  plannedMinutes: number;
  confirmedMinutes: number;
  waitingMinutes: number;
  waitingSteps: number;
}

export interface SourceRuleView {
  source: ProgressSource;
  name: string;
  /** Registra sem perguntar. */
  automatic: boolean;
  /** Parou de sugerir nesta tarefa depois de recusas seguidas. */
  muted: boolean;
}

export interface TaskProgressView extends TaskLinksView {
  plans: BlockPlan[];
  progress: ProgressEstimate;
  sources: SourceRuleView[];
}

const SOURCE_OF: Record<LinkKind, ProgressSource> = {
  repo: 'github',
  app: 'guardian',
  folder: 'guardian',
  site: 'guardian',
  document: 'document',
  event: 'calendar',
};

/** Tudo o que a ficha da tarefa mostra do progresso automático. */
@Injectable()
export class TaskProgressService {
  constructor(
    private readonly links: TaskLinksService,
    private readonly calendar: CalendarProgressService,
    private readonly suggestions: SuggestionsService,
    private readonly learning: ProgressLearningService,
    private readonly rules: AutoRulesService,
    private readonly tasks: TaskRepository,
    private readonly pomodoro: PomodoroService,
    private readonly settings: SettingsService,
  ) {}

  async view(userId: string, taskId: string): Promise<TaskProgressView> {
    const view = await this.links.view(userId, taskId);
    await this.calendar.refresh(userId);
    const [plans, progress, sources] = await Promise.all([
      this.calendar.plansOf(userId, taskId, view.links),
      this.estimate(userId, taskId),
      this.sourcesOf(userId, taskId, view.links),
    ]);
    return { ...view, plans, progress, sources };
  }

  private async estimate(userId: string, taskId: string): Promise<ProgressEstimate> {
    const [task, settings, worked, waiting] = await Promise.all([
      this.tasks.findById(taskId),
      this.settings.getSettings(userId),
      this.pomodoro.minutesOn(userId, taskId),
      this.suggestions.pending(userId, '9999-12-31', new Date(), taskId),
    ]);
    if (!task) throw new NotFoundException('Tarefa não encontrada.');
    const focus = settings.pomodoroFocusMin || 25;
    return {
      plannedMinutes: Math.round((task.pomodorosPlanned ?? 0) * focus),
      // pomodoro marcado à mão não tem sessão gravada
      confirmedMinutes: Math.max(worked, Math.round((task.pomodorosDid ?? 0) * focus)),
      waitingMinutes: waiting.reduce((sum, item) => sum + (item.minutes ?? 0), 0),
      waitingSteps: waiting.filter((item) => item.kind === 'step').length,
    };
  }

  /** Só as fontes que esta tarefa usa e que a pessoa ligou. */
  private async sourcesOf(
    userId: string,
    taskId: string,
    links: TaskLinksView['links'],
  ): Promise<SourceRuleView[]> {
    const on: ProgressSource[] = [];
    for (const source of new Set(links.map((link) => SOURCE_OF[link.kind]))) {
      if (await this.suggestions.sourceOn(userId, source)) on.push(source);
    }
    const [automatic, muted] = await Promise.all([
      this.rules.of(userId, taskId),
      this.learning.mutedSources(userId, taskId, on),
    ]);
    return on.map((source) => ({
      source,
      name: sourceName(source),
      automatic: automatic.includes(source),
      muted: muted.includes(source),
    }));
  }
}
