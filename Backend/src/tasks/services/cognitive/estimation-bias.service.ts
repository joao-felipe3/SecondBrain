import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Debrief } from '../../../mirror/schemas/debrief.schema';
import { PomodoroSession, TRACKED_KIND } from '../../../pomodoro/pomodoro-session.schema';
import { TaskRepository } from '../../repositories/task.repository';
import { SettingsService } from '../../../settings/settings.service';
import {
  DEFAULT_LEARNED_PREFERENCES,
  SETTINGS_DEFAULTS,
  type LearnedPreferences,
} from '../../../settings/settings.defaults';

export const BIAS_MIN_SAMPLES = 3;

export interface BiasCategoryReport {
  tag: string;
  sampleSize: number;
  avgEstimatedMinutes: number;
  avgActualMinutes: number;
  suggestedMultiplier: number;
  label: string;
  appliedMultiplier: number | null;
}

export interface EstimationBiasResponse {
  minSamples: number;
  categories: BiasCategoryReport[];
  observedPatterns: {
    peakHour: number | null;
    preferredFocusMinutes: number | null;
    analyzedTasksCount: number;
  };
  learnedPreferences: LearnedPreferences;
}

@Injectable()
export class EstimationBiasService {
  constructor(
    private readonly taskRepository: TaskRepository,
    @InjectModel(PomodoroSession.name) private readonly sessionModel: Model<PomodoroSession>,
    private readonly settingsService: SettingsService,
    @InjectModel(Debrief.name) private readonly debriefModel: Model<Debrief>,
  ) {}

  async getEstimationBias(userId: string): Promise<EstimationBiasResponse> {
    const [settings, sessions, oneOffs] = await Promise.all([
      this.settingsService.getSettings(userId),
      this.sessionModel
        .find({
          userId: String(userId),
          kind: { $in: ['focus', 'maker', TRACKED_KIND] },
          actualSeconds: { $gt: 0 },
          taskId: { $ne: null },
        })
        .lean(),
      // a pessoa disse que o desvio foi só daquela vez: não serve para prever as próximas
      this.debriefModel.distinct('taskId', { userId: { $eq: String(userId) }, estimate: 'one-off' }),
    ]);

    const secondsByTask = new Map<string, number>();
    const secondsByHour = new Map<number, number>();
    const completedFocusDurations: number[] = [];

    for (const s of sessions) {
      const tid = s.taskId ? String(s.taskId) : '';
      const secs = Math.max(0, Number(s.actualSeconds ?? 0));
      if (tid) {
        secondsByTask.set(tid, (secondsByTask.get(tid) ?? 0) + secs);
      }
      // o tempo sem cronômetro mede a tarefa, mas não diz nada sobre como a pessoa foca
      if (s.completed && s.kind !== TRACKED_KIND) {
        const hour = new Date(s.startedAt).getUTCHours();
        secondsByHour.set(hour, (secondsByHour.get(hour) ?? 0) + secs);
        if (s.kind === 'focus') {
          completedFocusDurations.push(secs / 60);
        }
      }
    }

    let peakHour: number | null = null;
    const focused = sessions.filter((s) => s.completed && s.kind !== TRACKED_KIND).length;
    if (focused >= BIAS_MIN_SAMPLES && secondsByHour.size) {
      let bestHour = 0;
      let bestSecs = -1;
      for (const [h, sec] of secondsByHour.entries()) {
        if (sec > bestSecs) {
          bestSecs = sec;
          bestHour = h;
        }
      }
      peakHour = bestHour;
    }

    const preferredFocusMinutes =
      completedFocusDurations.length >= BIAS_MIN_SAMPLES
        ? Math.round(completedFocusDurations.reduce((a, b) => a + b, 0) / completedFocusDurations.length)
        : null;

    const completedTasks =
      secondsByTask.size > 0
        ? await this.taskRepository.find({
            ids: [...secondsByTask.keys()],
            concluded: true,
          })
        : [];

    const focusMin = settings.pomodoroFocusMin ?? SETTINGS_DEFAULTS.pomodoroFocusMin;
    const buckets = new Map<
      string,
      { sampleSize: number; estimatedMinutes: number; actualMinutes: number }
    >();

    for (const task of completedTasks) {
      const tid = String(task.id || task._id);
      const actualSeconds = secondsByTask.get(tid) ?? 0;
      if (actualSeconds <= 0 || oneOffs.includes(tid)) continue;

      const estimatedMinutes =
        task.pertExpectedMinutes && task.pertExpectedMinutes > 0
          ? task.pertExpectedMinutes
          : Math.max(1, Number(task.pomodorosPlanned || 1)) * focusMin;
      const actualMinutes = actualSeconds / 60;

      const rawTags = [
        ...(Array.isArray(task.themeTag) ? task.themeTag : []),
        ...(task.contextTag ? [task.contextTag] : []),
      ]
        .map((t) => String(t).trim().toLowerCase())
        .filter(Boolean);
      const tags = rawTags.length ? [...new Set(rawTags)] : ['geral'];

      for (const tag of tags) {
        const prev = buckets.get(tag) ?? {
          sampleSize: 0,
          estimatedMinutes: 0,
          actualMinutes: 0,
        };
        prev.sampleSize += 1;
        prev.estimatedMinutes += estimatedMinutes;
        prev.actualMinutes += actualMinutes;
        buckets.set(tag, prev);
      }
    }

    const appliedMap = settings.learnedPreferences?.tagMultipliers ?? {};
    const categories: BiasCategoryReport[] = [];

    for (const [tag, b] of buckets.entries()) {
      if (b.sampleSize < BIAS_MIN_SAMPLES) continue;
      const rawRatio = b.actualMinutes / Math.max(1, b.estimatedMinutes);
      const suggestedMultiplier = Math.min(5, Math.max(0.25, Number(rawRatio.toFixed(2))));
      categories.push({
        tag,
        sampleSize: b.sampleSize,
        avgEstimatedMinutes: Math.round(b.estimatedMinutes / b.sampleSize),
        avgActualMinutes: Math.round(b.actualMinutes / b.sampleSize),
        suggestedMultiplier,
        label: `×${suggestedMultiplier}`,
        appliedMultiplier: appliedMap[tag] ?? null,
      });
    }

    categories.sort((a, b) => b.sampleSize - a.sampleSize);

    return {
      minSamples: BIAS_MIN_SAMPLES,
      categories,
      observedPatterns: {
        peakHour,
        preferredFocusMinutes,
        analyzedTasksCount: completedTasks.length,
      },
      learnedPreferences: settings.learnedPreferences ?? {
        ...DEFAULT_LEARNED_PREFERENCES,
        tagMultipliers: {},
      },
    };
  }

  applyPreference(
    userId: string,
    patch: {
      tag?: string;
      multiplier?: number;
      peakHour?: number | null;
      preferredFocusMinutes?: number | null;
    },
  ) {
    return this.settingsService.applyLearnedPreference(userId, patch);
  }

  resetPreferences(userId: string) {
    return this.settingsService.resetLearnedPreferences(userId);
  }
}
