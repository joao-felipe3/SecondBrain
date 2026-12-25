import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { SuggestionsAiService } from '../../../ai/services/tasks/suggestions-ai.service';
import { TaskRecord } from '../../domain/task.types';
import { TaskRepository } from '../../repositories/task.repository';
import { TaskCompletionFeedbackDocument } from '../../schemas/task-completion-feedback.schema';
import {
  CompletionFeedbackPayloadDto,
  GenerateFeedbackOnCompletionDto,
  CompletionFeedbackResult,
  CompletionFeedbackResponse,
  NextStepSuggestion,
  SaveSuccessFeedbackDto,
  SaveErrorFeedbackOnCompletionDto,
  ChecklistItemDto,
} from '../../dto';
import { buildFeedbackPrompt } from '../../../ai/prompts';

export { CompletionFeedbackPayloadDto as CompletionFeedbackPayload, CompletionFeedbackResponse };

@Injectable()
export class FeedbackService {
  constructor(
    private readonly suggestionsAiService: SuggestionsAiService,
    private readonly tasks: TaskRepository,
    @InjectModel('TaskCompletionFeedback')
    private readonly feedbackModel: Model<TaskCompletionFeedbackDocument>,
  ) {}

  // ===========================================================================
  // 1. Public API Methods
  // ===========================================================================

  async generateCompletionFeedback(id: string, payload?: CompletionFeedbackPayloadDto): Promise<string> {
    const task = await this.validateAndGetTask(id);
    const inputSnapshot = this.createInputSnapshot(task);

    if (this.isUserFeedbackPayload(payload)) {
      return this.saveUserFeedback(task, inputSnapshot, payload!);
    }

    const timeSpentMinutes = task.pomodorosDid ? task.pomodorosDid * 25 : undefined;
    try {
      const structured = await this.generateFeedbackOnCompletion({
        task,
        checklist: task.checklist,
        timeSpentMinutes,
      });
      return JSON.stringify(structured);
    } catch (err: unknown) {
      try {
        await this.saveErrorFeedback(task, inputSnapshot, err as Error);
      } catch {
        // Ignore database creation errors when tracking errors
      }
      const checklistSummary = this.buildChecklistSummary(task.checklist);
      const percent = this.calculateChecklistCompletionPercent(checklistSummary);
      const fallback = this.buildDeterministicFeedback({
        task,
        checklistSummary,
        percent,
        timeSpentMinutes,
      });
      return JSON.stringify(fallback);
    }
  }

  async getCompletionFeedback(id: string): Promise<CompletionFeedbackResponse | null> {
    if (!id || !Types.ObjectId.isValid(id)) {
      throw new BadRequestException(`ID inválido: ${id}`);
    }

    const feedback = await this.feedbackModel
      .findOne({ task: id, feedback: { $exists: true, $ne: null } })
      .sort({ createdAt: -1 })
      .select('feedback createdAt')
      .exec();

    if (!feedback) return null;

    return {
      feedback: feedback.feedback || '',
      createdAt: feedback.createdAt || new Date(),
    };
  }

  async generateFeedbackOnCompletion(
    params: GenerateFeedbackOnCompletionDto,
  ): Promise<CompletionFeedbackResult> {
    const { task, checklist, timeSpentMinutes } = params;
    if (!task || !task._id) {
      throw new BadRequestException('Task inválida');
    }

    const checklistSummary = this.buildChecklistSummary(checklist);
    const percent = this.calculateChecklistCompletionPercent(checklistSummary);
    const fallback = this.buildDeterministicFeedback({
      task,
      checklistSummary,
      percent,
      timeSpentMinutes,
    });
    const prompt = buildFeedbackPrompt({
      taskName: String(task.name || ''),
      taskDescription: task.description ? String(task.description) : undefined,
      percent,
      checklistLength: checklistSummary.length,
      timeSpentMinutes,
    });

    try {
      const feedbackObj = await this.suggestionsAiService.generateCompletionFeedbackStructured(prompt);

      const normalized: CompletionFeedbackResult = {
        celebration: feedbackObj?.celebration || fallback.celebration,
        validation: feedbackObj?.validation || fallback.validation,
        question: feedbackObj?.question || fallback.question,
        suggestion: feedbackObj?.suggestion || fallback.suggestion,
      };

      await this.saveSuccessFeedback({
        task,
        checklistSummary,
        timeSpentMinutes,
        feedbackObj: normalized,
      });

      return normalized;
    } catch (err: unknown) {
      await this.saveErrorFeedbackOnCompletion({
        task,
        checklistSummary,
        timeSpentMinutes,
        error: err as Error,
      });
      try {
        await this.saveSuccessFeedback({
          task,
          checklistSummary,
          timeSpentMinutes,
          feedbackObj: fallback,
        });
      } catch {
        // Ignore database creation errors when persisting fallback feedback
      }
      return fallback;
    }
  }

  async suggestNextSteps(
    task: TaskRecord,
    feedback: string | Record<string, unknown>,
  ): Promise<NextStepSuggestion[]> {
    if (!task || !task._id) {
      throw new BadRequestException('Task inválida');
    }

    return this.suggestionsAiService.generateNextSteps({ taskName: task.name, feedback });
  }

  // ===========================================================================
  // 2. Private Helper Methods: Validation & Snapshotting
  // ===========================================================================

  private async validateAndGetTask(id: string): Promise<TaskRecord> {
    if (!id || !Types.ObjectId.isValid(id)) {
      throw new BadRequestException(`ID inválido: ${id}`);
    }

    const task = await this.tasks.findById(id);
    if (!task) throw new NotFoundException(`Task with id ${id} not found`);

    if (!task.isConcluded) {
      throw new BadRequestException('Task deve estar concluída para gerar feedback');
    }

    return task;
  }

  private createInputSnapshot(task: TaskRecord): Record<string, unknown> {
    return {
      name: task.name,
      description: task.description,
      checklist: task.checklist,
      pomodoros: task.pomodorosDid,
      difficulty: task.difficult,
    };
  }

  private isUserFeedbackPayload(payload?: CompletionFeedbackPayloadDto): boolean {
    if (!payload || typeof payload !== 'object') {
      return false;
    }
    const hasText = (v: unknown): boolean => typeof v === 'string' && v.trim().length > 0;
    return (
      hasText(payload.celebration) ||
      hasText(payload.validation) ||
      hasText(payload.question) ||
      hasText(payload.action) ||
      hasText(payload.impedimentType) ||
      hasText(payload.impediments) ||
      (Array.isArray(payload.impediments) && payload.impediments.length > 0) ||
      (Array.isArray(payload.selectedSteps) && payload.selectedSteps.length > 0)
    );
  }

  private buildDeterministicFeedback(params: {
    task: TaskRecord;
    checklistSummary: Array<{ item: string; completed: boolean }>;
    percent: number;
    timeSpentMinutes?: number;
  }): CompletionFeedbackResult {
    const taskName = String(params.task.name || 'Tarefa').trim() || 'Tarefa';
    const isUpkeep = params.task.kind === 'upkeep';
    const completedCount = params.checklistSummary.filter((c) => c.completed).length;
    const timeNote =
      params.timeSpentMinutes && params.timeSpentMinutes > 0
        ? ` Tempo dedicado: ${params.timeSpentMinutes} min.`
        : '';

    const celebration = isUpkeep
      ? `Manutenção "${taskName}" concluída — ordem e ritmo preservados!`
      : `Parabéns por concluir "${taskName}"!`;

    const validation =
      params.checklistSummary.length > 0
        ? `Checklist: ${params.percent}% completo (${completedCount}/${params.checklistSummary.length} passos).${timeNote}`
        : `Checklist: 100% completo — entrega registrada.${timeNote}`;

    const suggestion =
      params.percent < 100
        ? 'Sugestão: revisar os pontos não concluídos e planejar próximo passo (PDCA).'
        : isUpkeep
          ? 'Sugestão: aproveitar o ambiente em ordem para seguir seu próximo bloco com leveza.'
          : 'Sugestão: revisar o resultado entregue e planejar o próximo passo concreto (PDCA).';

    return {
      celebration,
      validation,
      question: 'Houve algum impedimento durante a execução? (resuma em 1 frase)',
      suggestion,
    };
  }

  // ===========================================================================
  // 3. Private Helper Methods: Persistences
  // ===========================================================================

  private async saveUserFeedback(
    task: TaskRecord,
    inputSnapshot: Record<string, unknown>,
    payload: CompletionFeedbackPayloadDto,
  ): Promise<string> {
    const feedbackText = JSON.stringify(payload);

    await this.feedbackModel.create({
      task: task._id,
      project: task.project ? new Types.ObjectId(task.project.toString()) : undefined,
      modelName: 'user-feedback',
      promptVersion: 'catchball-user-v1',
      inputSnapshot: {
        ...inputSnapshot,
        userFeedback: payload,
      },
      feedback: feedbackText,
    });

    return feedbackText;
  }

  private async saveErrorFeedback(
    task: TaskRecord,
    inputSnapshot: Record<string, unknown>,
    error: Error,
  ): Promise<void> {
    await this.feedbackModel.create({
      task: task._id,
      project: task.project ? new Types.ObjectId(task.project.toString()) : undefined,
      modelName: this.suggestionsAiService.getModelName(),
      promptVersion: 'catchball-v1',
      inputSnapshot,
      error: String(error?.message ?? error),
    });
  }

  private async saveSuccessFeedback(params: SaveSuccessFeedbackDto): Promise<void> {
    const { task, checklistSummary, timeSpentMinutes, feedbackObj } = params;
    await this.feedbackModel.create({
      task: task._id,
      project: task.project ? new Types.ObjectId(task.project.toString()) : undefined,
      modelName: this.suggestionsAiService.getModelName(),
      promptVersion: 'catchball-v1',
      inputSnapshot: {
        name: task.name,
        checklist: checklistSummary,
        timeSpentMinutes,
      },
      feedback: JSON.stringify(feedbackObj),
    });
  }

  private async saveErrorFeedbackOnCompletion(params: SaveErrorFeedbackOnCompletionDto): Promise<void> {
    const { task, checklistSummary, timeSpentMinutes, error } = params;
    try {
      await this.feedbackModel.create({
        task: task._id,
        project: task.project ? new Types.ObjectId(task.project.toString()) : undefined,
        modelName: this.suggestionsAiService.getModelName(),
        promptVersion: 'catchball-v1',
        inputSnapshot: {
          name: task.name,
          checklist: checklistSummary,
          timeSpentMinutes,
        },
        error: String(error?.message ?? error),
      });
    } catch {
      // Ignore database creation errors when tracking errors
    }
  }

  // ===========================================================================
  // 4. Private Helper Methods: Formatting & Prompts
  // ===========================================================================

  private buildChecklistSummary(
    checklist?: Array<string | ChecklistItemDto>,
  ): Array<{ item: string; completed: boolean }> {
    if (!Array.isArray(checklist)) {
      return [];
    }
    return checklist.map((it) => ({
      item: typeof it === 'string' ? it : it.item,
      completed: typeof it === 'string' ? false : !!it.completed,
    }));
  }

  private calculateChecklistCompletionPercent(
    checklistSummary: Array<{ item: string; completed: boolean }>,
  ): number {
    if (checklistSummary.length === 0) {
      return 100;
    }
    const completedCount = checklistSummary.filter((c) => c.completed).length;
    return Math.round((completedCount / checklistSummary.length) * 100);
  }
}
