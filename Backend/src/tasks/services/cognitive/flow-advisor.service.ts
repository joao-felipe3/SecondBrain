import { Injectable } from '@nestjs/common';
import { TaskRecord } from '../../domain/task.types';
import { TaskRepository } from '../../repositories/task.repository';
import { SettingsService } from '../../../settings/settings.service';
import { SETTINGS_DEFAULTS } from '../../../settings/settings.defaults';

export interface FlowHintItem {
  taskId: string;
  name: string;
  kind: 'anxious' | 'bored';
  reason: string;
  action: 'decompose' | 'batch';
  suggestion: string;
  difficulty: number;
  pomodorosPlanned: number;
  postponeCount: number;
}

export interface FlowHintsResponse {
  anxious: FlowHintItem[];
  bored: FlowHintItem[];
  counts: {
    anxious: number;
    bored: number;
    totalOpen: number;
  };
}

function isRecurringTemplate(task: TaskRecord): boolean {
  return Boolean(task.recurringRule) && task.isRecurringInstance === false && !task.parentRecurringId;
}

@Injectable()
export class FlowAdvisorService {
  constructor(
    private readonly taskRepository: TaskRepository,
    private readonly settingsService: SettingsService,
  ) {}

  async getFlowHints(userId: string, opts?: { projectId?: string }): Promise<FlowHintsResponse> {
    const [rawTasks, settings] = await Promise.all([
      this.taskRepository.find({
        concluded: false,
        shelved: false,
        ...(opts?.projectId ? { projectId: opts.projectId } : {}),
      }),
      this.settingsService.getSettings(userId),
    ]);

    const now = new Date();
    const dismissed = new Set(
      (settings.dismissedSuggestions ?? [])
        .filter((e) => e && new Date(e.until) > now)
        .map((e) => e.key),
    );

    const focusMin = settings.pomodoroFocusMin ?? SETTINGS_DEFAULTS.pomodoroFocusMin;
    const openTasks = rawTasks.filter((t) => !isRecurringTemplate(t) && t.status !== 'done');

    const anxious: FlowHintItem[] = [];
    const bored: FlowHintItem[] = [];

    for (const task of openTasks) {
      const taskId = String(task.id || task._id);
      if (dismissed.has(`flow:${taskId}`)) continue;

      const difficulty = Number(task.difficult ?? 2);
      const pomos = Number(task.pomodorosPlanned ?? 0);
      const postpones = Number(task.postponeCount ?? 0);
      const estimatedMinutes =
        task.pertExpectedMinutes && task.pertExpectedMinutes > 0
          ? task.pertExpectedMinutes
          : Math.max(1, pomos || 1) * focusMin;

      if (difficulty >= 4 || pomos >= 4 || postpones >= 2) {
        const reason =
          postpones >= 2
            ? `Adiada ${postpones}x`
            : difficulty >= 4
              ? `Dificuldade ${difficulty}/5`
              : `${pomos} pomodoros planejados`;
        anxious.push({
          taskId,
          name: task.name,
          kind: 'anxious',
          reason,
          action: 'decompose',
          suggestion: 'Decompor em sub-passos ou iniciar Sprint de 5 min',
          difficulty,
          pomodorosPlanned: pomos,
          postponeCount: postpones,
        });
        continue;
      }

      const isRepetitiveUpkeep =
        task.kind === 'upkeep' && Boolean(task.recurrency) && task.recurrency !== 'no-recurrence';

      if (difficulty <= 1 || estimatedMinutes <= 15 || isRepetitiveUpkeep) {
        const reason = isRepetitiveUpkeep
          ? 'Manutenção repetitiva'
          : estimatedMinutes <= 15
            ? `Curta duração (${Math.round(estimatedMinutes)} min)`
            : 'Baixa dificuldade';
        bored.push({
          taskId,
          name: task.name,
          kind: 'bored',
          reason,
          action: 'batch',
          suggestion: 'Agrupar em Batch ou ativar micro-recompensa',
          difficulty,
          pomodorosPlanned: pomos,
          postponeCount: postpones,
        });
      }
    }

    return {
      anxious,
      bored,
      counts: {
        anxious: anxious.length,
        bored: bored.length,
        totalOpen: openTasks.length,
      },
    };
  }
}
