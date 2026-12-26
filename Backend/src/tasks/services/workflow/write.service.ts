import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { CreateTaskDto } from '../../dto/task/create-task.dto';
import { CreateMicroTaskDto } from '../../dto/task/create-micro-task.dto';
import { assertCanConclude } from '../../domain/completion-rule';
import { TaskDraft, TaskPatch, TaskRecord } from '../../domain/task.types';
import { TaskRepository } from '../../repositories/task.repository';
import { ProjectRepository } from '../../../projects/repositories/project.repository';
import {
  DomainEventBus,
  DomainEvents,
  TaskCreatedEvent,
  TaskDeletedEvent,
  TaskPostponedEvent,
  TaskUpdatedEvent,
  BulkTasksCreatedEvent,
} from '../../../shared/events';
import { TasksMetricsService } from '../analysis/metrics.service';
import { CreateManyTasksOptionsDto } from '../../dto/task/create-many-tasks-options.dto';
import { TasksInputService } from './input.service';
import { isSeriesTemplate, seriesContentOf, syncLegacyTemplate } from './utils/habit-series.utils';
import { goalStart, isWeeklyGoal, normalizeRecurringRule, withSeriesDay } from './utils/recurring.utils';
import { anchorRepeat, editedRepeat } from './utils/repeat.utils';
import { ChecklistOperationsService } from '../intelligence/checklist-operations.service';

/**
 * O DTO já passou pela validação da rota; o mapeador do repositório só aproveita os campos da tarefa (Fase 7, item 5).
 */
const asDraft = (dto: CreateTaskDto): TaskDraft => dto as unknown as TaskDraft;

function localCalendarDay(date: Date): string {
  if (date.getUTCHours() === 0 && date.getUTCMinutes() === 0 && date.getUTCSeconds() === 0) {
    return date.toISOString().slice(0, 10);
  }
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

@Injectable()
export class TasksWriteService {
  private readonly logger = new Logger(TasksWriteService.name);

  constructor(
    private readonly tasks: TaskRepository,
    private readonly projects: ProjectRepository,
    private readonly events: DomainEventBus,
    private readonly metricsService: TasksMetricsService,
    private readonly tasksInputService: TasksInputService,
    private readonly checklistOperationsService: ChecklistOperationsService,
  ) {}

  // ===========================================================================
  // 1. Creation
  // ===========================================================================

  public async createMany(
    createTaskDtos: CreateTaskDto[],
    options?: CreateManyTasksOptionsDto,
  ): Promise<TaskRecord[]> {
    const tasks = Array.isArray(createTaskDtos) ? createTaskDtos : [];
    if (tasks.length === 0) return [];

    const ordered = Boolean(options?.ordered);
    const shouldRecalculateStats = Boolean(options?.recalculateProjectStats);

    await this.prepareTasksForInsert(tasks, options);

    const inserted = await this.performInsertMany(tasks, ordered);

    this.postInsertProcessing(inserted, shouldRecalculateStats);

    return inserted;
  }

  public async createMicroTask(createMicroTaskDto: CreateMicroTaskDto): Promise<TaskRecord> {
    this.tasksInputService.validatePertInput(createMicroTaskDto);

    const normalizedChecklist = this.tasksInputService.normalizeChecklist(createMicroTaskDto.checklist);
    const payload = this.buildMicroTaskPayload(createMicroTaskDto, normalizedChecklist);

    this.validateMicroTaskChecklistInput(createMicroTaskDto, normalizedChecklist);
    await this.ensureChecklistGenerated(createMicroTaskDto, payload);
    this.validateChecklistStructure(normalizedChecklist);

    return this.createTaskCore(payload);
  }

  public async createTaskCore(createTaskDto: CreateTaskDto): Promise<TaskRecord> {
    await this.resolveProject(createTaskDto);
    this.applyDerivedFields(createTaskDto);

    const { remindAt } = createTaskDto;
    const savedTask = await this.tasks.create({
      ...asDraft(createTaskDto),
      ...(remindAt ? { reminder: { at: remindAt } } : {}),
    });

    const projectId = savedTask.project;
    this.events.publish(DomainEvents.TaskCreated, new TaskCreatedEvent(savedTask, projectId));

    return savedTask;
  }

  // ===========================================================================
  // 2. Update
  // ===========================================================================

  /** Marca a tarefa como ação de mitigação de um risco (rende o butim de prevenção). */
  public async markAsPrevention(id: string): Promise<void> {
    await this.tasks.update(id, { prevention: true });
  }

  /** `advised`: a data mudou por sugestão aceita do app, e isso não conta como adiamento (ADR-032). */
  public async update(
    id: string,
    updateTaskDto: Partial<CreateTaskDto>,
    { advised = false }: { advised?: boolean } = {},
  ): Promise<TaskRecord | null> {
    this.assertValidObjectId(id);

    const oldTask = await this.tasks.findById(String(id));
    const oldProjectId = oldTask?.project;

    await this.resolveProject(updateTaskDto as CreateTaskDto);

    this.applyDerivedFieldsOnUpdate(updateTaskDto, oldTask);

    const sanitizedPayload = this.sanitizeUpdatePayload(updateTaskDto) as TaskPatch;
    const { remindAt } = updateTaskDto;
    if (remindAt === null) sanitizedPayload.reminder = null;
    // a mesma hora de novo não avisa duas vezes
    else if (remindAt && remindAt.getTime() !== oldTask?.reminder?.at.getTime()) {
      sanitizedPayload.reminder = { at: remindAt };
    }
    if (oldTask) {
      if (sanitizedPayload.isConcluded && !oldTask.isConcluded) {
        assertCanConclude({ ...oldTask, ...sanitizedPayload } as TaskRecord);
      }
      this.keepRepeatConsistent(oldTask, sanitizedPayload);
      await this.keepSeriesConsistent(oldTask, sanitizedPayload);
    }
    let updatedTask = await this.tasks.update(String(id), sanitizedPayload);

    if (updatedTask && oldTask && !advised && !oldTask.isConcluded && updateTaskDto.deadline) {
      // de sem prazo para uma data não é adiar
      const oldDay = oldTask.deadline ? localCalendarDay(new Date(oldTask.deadline)) : '';
      const nextDate = new Date(updateTaskDto.deadline);
      const nextDay = Number.isNaN(nextDate.getTime()) ? '' : localCalendarDay(nextDate);
      if (nextDay && oldTask.deadline && nextDay > oldDay) {
        const incremented = await this.tasks.incrementPostponeCount(String(id));
        if (incremented) updatedTask = incremented;
        await this.events.publishAndWait(
          DomainEvents.TaskPostponed,
          new TaskPostponedEvent(
            updatedTask,
            updatedTask.postponeCount ?? 1,
            oldTask.deadline,
            nextDate,
          ),
        );
      }
    }

    if (updatedTask) {
      const newProjectId = updatedTask.project;
      this.events.publish(
        DomainEvents.TaskUpdated,
        new TaskUpdatedEvent(updatedTask, newProjectId, oldProjectId),
      );
    }

    return updatedTask;
  }

  // ===========================================================================
  // 3. Delete
  // ===========================================================================

  public async remove(id: string): Promise<boolean> {
    this.assertValidObjectId(id);

    const task = await this.getTaskOrThrow(id);

    const result = await this.tasks.delete(id);

    if (result) {
      this.events.publish(DomainEvents.TaskDeleted, new TaskDeletedEvent(id, task?.project));
    }

    return result !== null;
  }

  // ===========================================================================
  // 5. Private Helpers
  // ===========================================================================

  private async resolveProject(createTaskDto: CreateTaskDto): Promise<void> {
    if (!createTaskDto.project || typeof createTaskDto.project !== 'string') {
      return;
    }

    const project = createTaskDto.project;
    const isObjectId = /^[a-f\d]{24}$/i.test(project);
    const found =
      (isObjectId ? await this.projects.findById(project) : null) ??
      (await this.projects.findOne({ name: project }));
    if (!found) {
      throw new NotFoundException(`Project not found by id or name '${project}'`);
    }

    createTaskDto.project = found.id;
  }

  /**
   * Métricas de planejamento (PERT, risco, EVM). A recompensa não é mais calculada aqui: `prize` e `experience` da
   * tarefa ficaram como campos antigos, sem uso, e o XP e as moedas saem só do jogo (P-06 da Fase 7).
   */
  private applyDerivedFields(dto: Partial<CreateTaskDto>): void {
    if (dto.repeat) dto.repeat = dto.recurringRule ? null : anchorRepeat(dto.repeat, dto.deadline);
    this.metricsService.applyPertEstimates(dto);
    this.metricsService.applyRtmRisk(dto);
    this.metricsService.applyEvmMetrics(dto);
  }

  /** Hábito precisa de data e tem a regra dele: não fica sem prazo nem ganha a repetição comum. */
  private keepRepeatConsistent(task: TaskRecord, patch: TaskPatch): void {
    const wasHabit = Boolean(task.parentRecurringId || task.recurringRule);
    if (wasHabit && patch.deadline === null) delete patch.deadline;
    if (patch.deadline === null) patch.late = false;
    const repeat = wasHabit || patch.recurringRule ? null : editedRepeat(task, patch);
    if (repeat === undefined) return;
    if (repeat || task.repeat) patch.repeat = repeat;
    else delete patch.repeat;
  }

  /**
   * A regra de recorrência é da série, não da ocorrência: aqui a edição vale só para esta tarefa (a série inteira muda
   * por `TasksRecurringService.updateSeries`). Uma tarefa comum que recebe uma regra vira a primeira ocorrência de uma
   * série nova; gravar a regra direto nela a transformaria em modelo, e ela sumiria do mural.
   */
  private async keepSeriesConsistent(task: TaskRecord, patch: TaskPatch): Promise<void> {
    if (task.parentRecurringId) {
      const template = await this.tasks.findById(task.parentRecurringId);
      if (template && isSeriesTemplate(template)) {
        if (!task.isConcluded) await syncLegacyTemplate(this.tasks, task, template);
        delete patch.recurringRule;
        return;
      }
    }
    if (!patch.recurringRule) return;
    if (task.isConcluded && !task.recurringRule) {
      delete patch.recurringRule;
      return;
    }

    const scheduled = new Date(patch.deadline ?? task.deadline ?? new Date());
    if (!task.deadline) patch.deadline = scheduled;
    const rule = withSeriesDay(normalizeRecurringRule(patch.recurringRule), scheduled);
    patch.recurringRule = rule;
    if (task.recurringRule) return;

    const template = await this.tasks.create({
      ...seriesContentOf(task),
      ...seriesContentOf(patch as Partial<TaskRecord>),
      name: patch.name ?? task.name,
      userId: task.userId,
      kind: patch.kind ?? task.kind,
      pillar: patch.pillar ?? task.pillar,
      deadline: scheduled,
      microTaskType: 'habit',
      isRecurringInstance: false,
      recurringState: 'pending',
      recurringRule: rule,
    } as TaskDraft);
    Object.assign(patch, {
      microTaskType: 'habit',
      parentRecurringId: template.id,
      isRecurringInstance: true,
      recurringState: 'pending',
      recurringDate: scheduled,
      ...(isWeeklyGoal(rule) ? goalStart(scheduled, rule) : {}),
    });
  }

  private async resolveProjects(tasks: CreateTaskDto[]): Promise<void> {
    for (const task of tasks) {
      await this.resolveProject(task);
    }
  }

  /**
   * Atualização parcial: só recalcula o que o corpo recebido de fato toca, usando a tarefa antiga para
   * completar o resto. Sem isso, um PATCH só com `deadline` marcava risco.
   */
  private applyDerivedFieldsOnUpdate(dto: Partial<CreateTaskDto>, oldTask: TaskRecord | null): void {
    this.metricsService.applyPertEstimates(dto);
    this.metricsService.applyEvmMetrics(dto, oldTask);

    const touches = (...fields: (keyof CreateTaskDto)[]) =>
      fields.some((field) => Object.prototype.hasOwnProperty.call(dto, field));

    if (touches('requirementIds', 'journeyItemIds', 'parentWbsNodeId', 'wbsPath')) {
      this.metricsService.applyRtmRisk(dto, oldTask);
    }
  }

  private applyDerivedFieldsBatch(tasks: CreateTaskDto[]): void {
    for (const task of tasks) {
      this.applyDerivedFields(task);
    }
  }

  private recalculateProjectsStats(tasks: TaskRecord[]): void {
    const uniqueProjectIds = Array.from(
      new Set(tasks.map((task) => task.project).filter((id): id is string => Boolean(id))),
    );

    if (uniqueProjectIds.length > 0) {
      this.events.publish(
        DomainEvents.TasksBulkCreated,
        new BulkTasksCreatedEvent(tasks, uniqueProjectIds),
      );
    }
  }

  private assertValidObjectId(id: string): void {
    if (!id || id === 'null' || id === 'undefined' || !/^[a-f\d]{24}$/i.test(id)) {
      throw new BadRequestException(`ID inválido: ${id}`);
    }
  }

  private static readonly ALLOWED_UPDATE_FIELDS: readonly (keyof CreateTaskDto)[] = [
    'name',
    'description',
    'definitionOfDone',
    'successCriteria',
    'checklist',
    'pomodorosPlanned',
    'pomodorosDid',
    'pertOptimisticMinutes',
    'pertMostLikelyMinutes',
    'pertPessimisticMinutes',
    'pertExpectedMinutes',
    'pertVariance',
    'requirementIds',
    'journeyItemIds',
    'rtmRisk',
    'rtmRiskReason',
    'evmProgress',
    'evmPlannedValueMinutes',
    'evmEarnedValueMinutes',
    'evmSchedulePerformanceIndex',
    'evmAlert',
    'deadline',
    'repeat',
    'priority',
    'difficult',
    'kind',
    'pillar',
    'kit',
    'workType',
    'areaId',
    'project',
    'parentTaskId',
    'parentWbsNodeId',
    'wbsPath',
    'waveId',
    'waveSliceId',
    'generationBatchId',
    'milestoneId',
    // `experience` e `prize` saíram: são campos antigos e a recompensa vem do jogo (P-06)
    'isConcluded',
    'late',
    'recurrency',
    'notification',
    'microTaskType',
    'parentRecurringId',
    'isRecurringInstance',
    'recurringState',
    'recurringRule',
    'habitReminder',
  ];

  private sanitizeUpdatePayload(payload: Partial<CreateTaskDto>): Partial<CreateTaskDto> {
    if (!payload || typeof payload !== 'object') return {};
    const sanitized: Partial<CreateTaskDto> = {};
    for (const field of TasksWriteService.ALLOWED_UPDATE_FIELDS) {
      if (Object.prototype.hasOwnProperty.call(payload, field)) {
        const val = payload[field];
        if (val !== undefined) {
          sanitized[field] = val as never;
        }
      }
    }
    return sanitized;
  }

  private async getTaskOrThrow(id: string): Promise<TaskRecord> {
    const task = await this.tasks.findById(id);
    if (!task) throw new NotFoundException(`Task com ID ${id} não encontrada`);

    return task;
  }

  private validateMicroTaskChecklistInput(
    dto: CreateMicroTaskDto,
    normalizedChecklist: CreateTaskDto['checklist'],
  ): void {
    const checklistWasProvided = 'checklist' in dto;

    if (
      checklistWasProvided &&
      dto.autoGenerateChecklist === false &&
      (!normalizedChecklist || normalizedChecklist.length === 0)
    ) {
      throw new BadRequestException(
        'Checklist inválido: informe ao menos um item válido ou habilite autoGenerateChecklist.',
      );
    }
  }

  private async ensureChecklistGenerated(
    dto: CreateMicroTaskDto,
    payload: CreateTaskDto,
  ): Promise<void> {
    const shouldGenerateChecklist =
      dto.autoGenerateChecklist !== false && (!payload.checklist || payload.checklist.length === 0);

    if (!shouldGenerateChecklist) return;

    const generated = await this.checklistOperationsService.generateChecklistWithHistory({
      taskName: payload.name,
      description: payload.description,
      microTaskType: payload.microTaskType,
      projectId: payload.project,
    });
    payload.checklist = this.tasksInputService.normalizeChecklist(generated);
  }

  private validateChecklistStructure(normalizedChecklist: CreateTaskDto['checklist']): void {
    if (!normalizedChecklist || normalizedChecklist.length === 0) return;

    const shape = normalizedChecklist.map((it) =>
      typeof it === 'string'
        ? { item: it, completed: false }
        : { item: it.item, completed: it.completed },
    );

    const validation = this.checklistOperationsService.validateChecklistStructure(shape);

    if (!validation.isValid) {
      throw new BadRequestException(validation.reason);
    }
  }

  private buildMicroTaskPayload(
    dto: CreateMicroTaskDto,
    normalizedChecklist: CreateTaskDto['checklist'],
  ): CreateTaskDto {
    return {
      ...dto,
      checklist: normalizedChecklist,
      isRecurringInstance: Boolean(dto.isRecurringInstance),
    };
  }

  private async prepareTasksForInsert(
    tasks: CreateTaskDto[],
    options?: CreateManyTasksOptionsDto,
  ): Promise<void> {
    const resolveProject = Boolean(options?.resolveProject);
    if (resolveProject) await this.resolveProjects(tasks);

    this.applyDerivedFieldsBatch(tasks);
  }

  private async performInsertMany(tasks: CreateTaskDto[], ordered: boolean): Promise<TaskRecord[]> {
    const { inserted, error } = await this.tasks.createMany(tasks.map(asDraft), { ordered });
    if (error) {
      this.logger.warn('[createMany] insertMany error (partial inserts possible)', {
        message: error.message,
        inserted: inserted.length,
        writeErrors: error.failed,
      });
    }
    return inserted;
  }

  private postInsertProcessing(inserted: TaskRecord[], shouldRecalculateStats: boolean): void {
    if (!shouldRecalculateStats) return;
    this.recalculateProjectsStats(inserted);
  }
}
