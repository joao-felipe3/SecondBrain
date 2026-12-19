import { Injectable } from '@nestjs/common';
import { TaskRecord } from '../../domain/task.types';
import { TaskRepository } from '../../repositories/task.repository';
import { SettingsService } from '../../../settings/settings.service';
import { SETTINGS_DEFAULTS } from '../../../settings/settings.defaults';

export interface ZeigarnikItem {
  taskId: string;
  name: string;
  status: string;
  project?: string;
  priority: number;
  postponeCount: number;
  checklistCompleted: number;
  checklistTotal: number;
  urgencyScore: number;
  reason: string;
  deadline?: Date;
}

export interface ProjectChunkGroup {
  projectId: string;
  totalTasks: number;
  chunks: Array<{
    chunkKey: string;
    label: string;
    taskIds: string[];
    count: number;
  }>;
}

export interface CognitiveSummaryResponse {
  visibleLimit: number;
  chunkingThreshold: number;
  zeigarnikItems: ZeigarnikItem[];
  nextStep: ZeigarnikItem | null;
  projectChunks: ProjectChunkGroup[];
  activeDismissedKeys: string[];
}

function isRecurringTemplate(task: TaskRecord): boolean {
  return Boolean(task.recurringRule) && task.isRecurringInstance === false && !task.parentRecurringId;
}

function checklistStats(task: TaskRecord): { completed: number; total: number } {
  const list = Array.isArray(task.checklist) ? task.checklist : [];
  let completed = 0;
  for (const entry of list) {
    if (entry && typeof entry === 'object' && entry.completed) completed += 1;
  }
  return { completed, total: list.length };
}

function buildReason(task: TaskRecord, completed: number, total: number): string {
  const postpones = task.postponeCount ?? 0;
  if (task.status === 'doing') return 'Em andamento';
  if (postpones >= 1) return `Adiada ${postpones}x`;
  if (total > 0 && completed > 0 && completed < total) return `Checklist ${completed}/${total}`;
  if (task.late) return 'Prazo vencido';
  return 'Próximo passo prioritário';
}

function scoreTask(task: TaskRecord, completed: number, total: number, nowMs: number): number {
  let score = 0;
  if (task.status === 'doing') score += 50;
  if ((task.postponeCount ?? 0) >= 1) score += Math.min(30, (task.postponeCount ?? 0) * 12);
  if (total > 0 && completed > 0 && completed < total) score += 20;
  if (task.late) score += 25;
  score += Math.min(16, (task.priority ?? 1) * 4);
  if (task.deadline) {
    const hoursLeft = (new Date(task.deadline).getTime() - nowMs) / 3600_000;
    if (hoursLeft <= 24) score += 15;
    else if (hoursLeft <= 72) score += 8;
  }
  return score;
}

@Injectable()
export class ZeigarnikService {
  constructor(
    private readonly taskRepository: TaskRepository,
    private readonly settingsService: SettingsService,
  ) {}

  async getCognitiveSummary(
    userId: string,
    opts?: { projectId?: string },
  ): Promise<CognitiveSummaryResponse> {
    const [rawTasks, settings] = await Promise.all([
      this.taskRepository.find({
        concluded: false,
        shelved: false,
        ...(opts?.projectId ? { projectId: opts.projectId } : {}),
      }),
      this.settingsService.getSettings(userId),
    ]);

    const visibleLimit = settings.cognitiveVisibleLimit ?? SETTINGS_DEFAULTS.cognitiveVisibleLimit;
    const chunkingThreshold = settings.chunkingThreshold ?? SETTINGS_DEFAULTS.chunkingThreshold;
    const now = new Date();
    const nowMs = now.getTime();

    const openTasks = rawTasks.filter((t) => !isRecurringTemplate(t) && t.status !== 'done');

    const scored: ZeigarnikItem[] = openTasks.map((task) => {
      const { completed, total } = checklistStats(task);
      return {
        taskId: String(task.id || task._id),
        name: task.name,
        status: task.status,
        project: task.project ? String(task.project) : undefined,
        priority: task.priority ?? 1,
        postponeCount: task.postponeCount ?? 0,
        checklistCompleted: completed,
        checklistTotal: total,
        urgencyScore: scoreTask(task, completed, total, nowMs),
        reason: buildReason(task, completed, total),
        deadline: task.deadline,
      };
    });

    scored.sort((a, b) => b.urgencyScore - a.urgencyScore);

    const zeigarnikItems = scored.filter(
      (item) =>
        item.status === 'doing' ||
        item.postponeCount >= 1 ||
        (item.checklistTotal > 0 &&
          item.checklistCompleted > 0 &&
          item.checklistCompleted < item.checklistTotal),
    );

    const nextStep = zeigarnikItems[0] ?? scored[0] ?? null;

    // Chunking progressivo por projeto quando > chunkingThreshold tarefas abertas
    const byProject = new Map<string, TaskRecord[]>();
    for (const task of openTasks) {
      if (!task.project) continue;
      const pid = String(task.project);
      const arr = byProject.get(pid) ?? [];
      arr.push(task);
      byProject.set(pid, arr);
    }

    const projectChunks: ProjectChunkGroup[] = [];
    for (const [projectId, tasks] of byProject.entries()) {
      if (tasks.length <= chunkingThreshold) continue;
      const groups = new Map<string, string[]>();
      for (const t of tasks) {
        const key = String(t.waveId || t.parentWbsNodeId || 'sem-etapa');
        const list = groups.get(key) ?? [];
        list.push(String(t.id || t._id));
        groups.set(key, list);
      }
      projectChunks.push({
        projectId,
        totalTasks: tasks.length,
        chunks: Array.from(groups.entries()).map(([chunkKey, taskIds]) => ({
          chunkKey,
          label: chunkKey === 'sem-etapa' ? 'Sem etapa definida' : `Bloco ${chunkKey}`,
          taskIds,
          count: taskIds.length,
        })),
      });
    }

    const activeDismissedKeys = (settings.dismissedSuggestions ?? [])
      .filter((entry) => entry && new Date(entry.until) > now)
      .map((entry) => entry.key);

    return {
      visibleLimit,
      chunkingThreshold,
      zeigarnikItems,
      nextStep,
      projectChunks,
      activeDismissedKeys,
    };
  }

  async dismissSuggestion(
    userId: string,
    key: string,
    cooldownHours = 24,
  ): Promise<{ key: string; until: Date }> {
    const until = await this.settingsService.dismissSuggestion(userId, key, cooldownHours);
    return { key, until };
  }
}
