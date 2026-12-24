import { Injectable, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { buildMonitoringClassifyPrompt } from '../../ai/prompts/monitoring/classify-signal.prompts';
import { generateValidated, type TextGenerator } from '../../ai/guardrails/validated-generation';
import { GeminiExecutorService } from '../../ai/services/core/gemini-executor.service';
import { ProjectRepository } from '../../projects/repositories/project.repository';
import { SettingsService } from '../../settings/settings.service';
import { TaskRepository } from '../../tasks/repositories/task.repository';
import {
  classifySignalLocally,
  type ClassificationSource,
  type SignalClassification,
} from '../rules/signal-sanitizer.util';
import { ContextSignal } from '../schemas/context-signal.schema';

export interface ClassifySignalInput {
  userId: string;
  sanitizedText: string;
  appOrSite?: string | null;
  categoryHint?: string | null;
  activeTaskId?: string | null;
  allowAi: boolean;
  dayKey: string;
}

export interface ClassifySignalResult {
  classification: SignalClassification;
  confidence: number;
  rationale: string;
  classificationSource: ClassificationSource;
}

@Injectable()
export class SignalClassifierService {
  constructor(
    @InjectModel(ContextSignal.name)
    private readonly signalModel: Model<ContextSignal>,
    private readonly settingsService: SettingsService,
    private readonly tasks: TaskRepository,
    private readonly projects: ProjectRepository,
    @Optional() private readonly gemini?: GeminiExecutorService,
  ) {}

  async classify(input: ClassifySignalInput): Promise<ClassifySignalResult> {
    if (!input.allowAi || !this.gemini) {
      const local = classifySignalLocally(input.sanitizedText, input.categoryHint);
      return { ...local, classificationSource: 'heuristic' };
    }

    const settings = await this.settingsService.getSettings(input.userId);
    const maxPerDay = Number(settings.monitoringAiMaxPerDay ?? 20);
    if (maxPerDay <= 0) {
      const local = classifySignalLocally(input.sanitizedText, input.categoryHint);
      return { ...local, classificationSource: 'heuristic' };
    }

    const usedToday = await this.signalModel.countDocuments({
      userId: input.userId,
      dayKey: input.dayKey,
      classificationSource: 'ai',
    });
    if (usedToday >= maxPerDay) {
      const local = classifySignalLocally(input.sanitizedText, input.categoryHint);
      return { ...local, classificationSource: 'heuristic' };
    }

    try {
      const [activeTask, recentCorrections] = await Promise.all([
        input.activeTaskId
          ? this.tasks.findById(input.activeTaskId).catch(() => null)
          : this.tasks.findOne({ status: 'doing', shelved: false }).catch(() => null),
        this.signalModel
          .find({
            userId: input.userId,
            classificationSource: 'user-corrected',
            allowAiSnapshot: { $ne: false },
          })
          .sort({ updatedAt: -1 })
          .limit(6)
          .select({ sanitizedText: 1, classification: 1 })
          .lean()
          .exec(),
      ]);

      const project = activeTask?.project
        ? await this.projects.findById(String(activeTask.project)).catch(() => null)
        : null;

      const prompt = buildMonitoringClassifyPrompt({
        sanitizedText: input.sanitizedText,
        appOrSite: input.appOrSite,
        activeTaskName: activeTask?.name ?? null,
        activeProjectName: project?.name ?? null,
        recentCorrections: recentCorrections.map((c) => ({
          text: c.sanitizedText,
          classification: c.classification,
        })),
      });

      const generator: TextGenerator = {
        generateContent: (p, opts) =>
          this.gemini!.generateContent(p, {
            ...opts,
            promptId: opts?.promptId ?? 'monitoring.classify-signal',
          }),
      };

      const parsed = (await generateValidated(generator, 'monitoring.classify-signal', prompt, {
        responseMimeType: 'application/json',
        temperature: 0.2,
        maxOutputTokens: 1024,
      })) as {
        classification: SignalClassification;
        confidence: number;
        rationale: string;
      };

      return {
        classification: parsed.classification,
        confidence: Number(parsed.confidence.toFixed(2)),
        rationale: parsed.rationale,
        classificationSource: 'ai',
      };
    } catch {
      // Fallback determinístico local abaixo
    }

    const local = classifySignalLocally(input.sanitizedText, input.categoryHint);
    return { ...local, classificationSource: 'heuristic' };
  }
}
