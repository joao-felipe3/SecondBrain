import { Injectable, NotFoundException, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import type { GameSettings } from '../../../gamification/game-settings.types';
import { DurabilityService } from '../../../gamification/services/durability.service';
import { PomodoroService } from '../../../pomodoro/pomodoro.service';
import { SettingsService } from '../../../settings/settings.service';
import { DEFAULT_USER_ID } from '../../../shared/user/default-user';
import { TaskRepository } from '../../../tasks/repositories/task.repository';
import { ProjectRepository } from '../../repositories/project.repository';
import { ProjectWave } from '../../schemas/project-wave.schema';
import { computeNarrativeLandmarks, type NarrativeProgressView } from './narrative-progress.util';

@Injectable()
export class NarrativeProgressService {
  constructor(
    private readonly projects: ProjectRepository,
    private readonly tasks: TaskRepository,
    @InjectModel(ProjectWave.name) private readonly waveModel: Model<ProjectWave>,
    @Optional() private readonly pomodoro?: PomodoroService,
    @Optional() private readonly durability?: DurabilityService,
    @Optional() private readonly settings?: SettingsService,
  ) {}

  async getLandmarks(projectId: string): Promise<NarrativeProgressView> {
    const project = await this.projects.findById(projectId);
    if (!project) {
      throw new NotFoundException(`Projeto "${projectId}" não encontrado.`);
    }

    const userId = DEFAULT_USER_ID;
    const [waves, tasks, allSessions, settingsDoc] = await Promise.all([
      this.waveModel.find({ projectId }).sort({ order: 1 }).lean().exec(),
      this.tasks.find({ projectId }),
      this.pomodoro
        ? this.pomodoro
            .list(userId)
            .catch(() => [] as Array<{ taskId?: string; completed?: boolean; kind?: string }>)
        : Promise.resolve([] as Array<{ taskId?: string; completed?: boolean; kind?: string }>),
      this.settings ? this.settings.getSettings(userId).catch(() => null) : Promise.resolve(null),
    ]);

    const taskIds = new Set(tasks.map((t) => String(t._id)));
    const projectSessions = (allSessions ?? []).filter((s) => s.taskId && taskIds.has(String(s.taskId)));
    const focusSessionsDone = projectSessions.filter(
      (s) => s.completed && (s.kind === 'focus' || s.kind === 'maker'),
    ).length;
    const drillsDone = projectSessions.filter((s) => s.completed && s.kind === 'sprint').length;

    const settingsObj =
      (settingsDoc as unknown as { toObject?: () => GameSettings } | null)?.toObject?.() ??
      (settingsDoc as unknown as GameSettings) ??
      {};
    const durState = this.durability
      ? await this.durability.state(userId, settingsObj).catch(() => ({ enabled: false, value: 100 }))
      : { enabled: false, value: 100 };

    const openMilestoneTasks = tasks.filter((t) => Boolean(t.milestoneId) && t.status !== 'done').length;
    return computeNarrativeLandmarks({
      projectId,
      narrativeMode: project.narrativeMode ?? 'journey',
      waves: waves.map((w) => ({ status: w.status })),
      tasks: tasks.map((t) => ({
        status: t.status,
        milestoneId: t.milestoneId ?? null,
        difficult: t.difficult,
      })),
      gateEvidence: {
        openMilestoneTasks,
        focusSessionsDone,
        drillsDone,
        durabilityEnabled: durState.enabled,
        durabilityValue: durState.value,
      },
    });
  }
}
