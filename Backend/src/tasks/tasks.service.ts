import { Injectable, NotFoundException } from '@nestjs/common';

// DTOs
import { CreateTaskDto } from './dto/task/create-task.dto';
import {
  GenerateAiSuggestionsDto,
  AiSuggestionsResponseDto,
  AiSuggestionsProgressDto,
} from './dto/intelligence/generate-ai-suggestions.dto';
import { CreateManyTasksOptionsDto } from './dto/task/create-many-tasks-options.dto';
import { FindByProjectIdOptionsDto } from './dto/query/find-by-project-id-options.dto';

// Schema
import { TaskAlertDocument } from './schemas/task-alert.schema';
import { TaskRecord } from './domain/task.types';
import { TaskRepository } from './repositories/task.repository';
import { TaskQueryService } from './services/workflow/task-query.service';

// Services
import { FeedbackService } from './services/intelligence';
import { TasksRecurringService, TasksCompletionService, TasksWriteService } from './services/workflow';
import { TasksAiSuggestionsService, ChecklistOperationsService } from './services/intelligence';
import { TasksHabitsService } from './services/monitoring';
import { TasksPertService } from './services/analysis';
import { PertAiService } from '../ai/services/tasks/pert-ai.service';
import { DomainEventBus, DomainEvents, TaskProgressUpdatedEvent } from '../shared/events';
import { TasksHierarchyService } from './services/dependencies';

@Injectable()
export class TasksService {
  constructor(
    private readonly taskRepository: TaskRepository,
    private readonly events: DomainEventBus,
    private readonly feedbackService: FeedbackService,
    private readonly tasksPertService: TasksPertService,
    private readonly pertAiService: PertAiService,
    private readonly tasksWriteService: TasksWriteService,
    private readonly tasksRecurringService: TasksRecurringService,
    private readonly tasksAiSuggestionsService: TasksAiSuggestionsService,
    private readonly tasksHabitsService: TasksHabitsService,
    private readonly tasksHierarchyService: TasksHierarchyService,
    private readonly checklistOperationsService: ChecklistOperationsService,
    private readonly tasksCompletionService: TasksCompletionService,
  ) {
    this.query = new TaskQueryService(taskRepository);
  }

  /** As leituras ficam no `TaskQueryService` (B-04); a fachada só repassa enquanto houver quem a use para isso. */
  private readonly query: TaskQueryService;

  public async recalculateProjectStats(projectId: string): Promise<void> {
    await Promise.resolve(
      this.events.publish(DomainEvents.TaskProgressUpdated, new TaskProgressUpdatedEvent('', projectId)),
    );
  }

  // ---------------------------------------- Creation / Write operations ----------------------------------------
  public async createMany(
    createTaskDtos: CreateTaskDto[],
    options?: CreateManyTasksOptionsDto,
  ): Promise<TaskRecord[]> {
    return this.tasksWriteService.createMany(createTaskDtos, options);
  }

  public async create(createTaskDto: CreateTaskDto): Promise<TaskRecord> {
    if (createTaskDto.microTaskType) {
      return this.tasksWriteService.createMicroTask({
        ...createTaskDto,
        autoGenerateChecklist: true,
      });
    }

    return this.createTaskCore(createTaskDto);
  }

  public async markAsPrevention(id: string): Promise<void> {
    return this.tasksWriteService.markAsPrevention(id);
  }

  private async createTaskCore(createTaskDto: CreateTaskDto): Promise<TaskRecord> {
    return this.tasksWriteService.createTaskCore(createTaskDto);
  }

  // ------------------------------ Update / Delete / Move ------------------------------

  // ------------------------------ Checklist / Validation ------------------------------

  public async validateCompletionRequirements(
    taskId: string,
  ): Promise<{ isValid: boolean; reason?: string }> {
    return this.checklistOperationsService.validateCompletionRequirements(taskId);
  }

  public async getValidationErrors(taskId: string): Promise<{ valid: boolean; errors: string[] }> {
    return this.checklistOperationsService.getValidationErrors(taskId);
  }

  // ------------------------------ Completion / Feedback ------------------------------
  public async markAsConcluded(id: string): Promise<TaskRecord> {
    // a conclusão de um hábito já agenda a próxima ocorrência dentro do serviço de conclusão
    return this.tasksCompletionService.markAsConcluded(id);
  }

  public async handleTaskCompletion(taskId: string): Promise<TaskRecord | null> {
    const task: TaskRecord | null = await this.tasksCompletionService.handleTaskCompletion(taskId);
    return task;
  }

  public async handleTaskSkipped(taskId: string): Promise<TaskRecord> {
    const task: TaskRecord = await this.tasksCompletionService.handleTaskSkipped(taskId);
    return task;
  }

  public async handleTaskDeferred(taskId: string, newDeadline: Date): Promise<TaskRecord> {
    const task: TaskRecord = await this.tasksCompletionService.handleTaskDeferred(taskId, newDeadline);
    return task;
  }

  public async checkDeviationAndCreateAlert(taskId: string): Promise<{
    alertCreated: boolean;
    alert?: TaskAlertDocument;
  }> {
    return this.tasksCompletionService.createDeviationAlertForTask(taskId);
  }

  // ------------------------------ Recurring / Habits ------------------------------

  public async deleteRecurringSeries(parentRecurringId: string): Promise<{ deletedCount: number }> {
    return this.tasksRecurringService.deleteRecurringSeries(parentRecurringId);
  }

  public async getStreakData(parentRecurringId: string): Promise<{
    currentStreak: number;
    longestStreak: number;
    aderencePercent: number;
    lastCompletedDate: Date | null;
  }> {
    return this.tasksHabitsService.getStreakData(parentRecurringId);
  }

  // ------------------------------ AI / PERT ------------------------------
  public async generateAiSuggestionsWithProgress(params: {
    dto: GenerateAiSuggestionsDto;
    onProgress: (progress: AiSuggestionsProgressDto) => void;
    onComplete: (result: AiSuggestionsResponseDto) => void;
    onError: (error: Error) => void;
  }): Promise<void> {
    await this.tasksAiSuggestionsService.generateAiSuggestionsWithProgress(params);
  }

  public async generateAiSuggestions(dto: GenerateAiSuggestionsDto): Promise<AiSuggestionsResponseDto> {
    const suggestions: AiSuggestionsResponseDto =
      await this.tasksAiSuggestionsService.generateAiSuggestions(dto);
    return suggestions;
  }

  public async suggestPertEstimates(
    taskType: string,
    description: string,
    projectContext?: string,
  ): Promise<Awaited<ReturnType<PertAiService['suggestPertEstimates']>>> {
    const estimates = await this.pertAiService.suggestPertEstimates({
      taskType,
      description,
      projectContext,
    });
    return estimates;
  }

  // ------------------------------ Read / Find operations ------------------------------
  public async findAll(): Promise<TaskRecord[]> {
    return await this.taskRepository.find();
  }

  public async findByProjectId(
    projectId: string,
    opts?: FindByProjectIdOptionsDto,
  ): Promise<TaskRecord[]> {
    return this.query.findByProjectId(projectId, opts);
  }

  public async findOne(id: string): Promise<TaskRecord | null> {
    return this.query.findOne(id);
  }

  public async findMicroTask(id: string): Promise<TaskRecord> {
    const task = await this.findOne(id);
    if (!task) {
      throw new NotFoundException(`Task with id ${id} not found`);
    }
    return task;
  }

  // ------------------------------ Hierarchy / Value ------------------------------
}
