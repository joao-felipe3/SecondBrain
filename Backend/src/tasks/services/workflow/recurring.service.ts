import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import { RecurringRuleDto, RecurringTaskOccurrenceDto } from '../../dto/task/create-task.dto';
import { CreateMicroTaskDto } from '../../dto/task/create-micro-task.dto';
import { DomainEventBus, DomainEvents, TaskDeletedEvent } from '../../../shared/events';
import { TaskRecord } from '../../domain/task.types';
import { TaskRepository } from '../../repositories/task.repository';
import {
  normalizeChecklistFromTask,
  computeParentRecurringId,
  assembleOccurrencePayload,
  normalizeRecurringRule,
  calculateNextRecurringDate,
  calculateFirstRecurringDate,
} from './utils/recurring.utils';
import { TasksWriteService } from './write.service';

@Injectable()
export class TasksRecurringService {
  constructor(
    private readonly tasks?: TaskRepository,
    private readonly events?: DomainEventBus,
    private readonly tasksWriteService?: TasksWriteService,
  ) {}

  public normalizeRecurringRule(
    recurringRule?: RecurringRuleDto,
    options?: {
      allowPastEndDate?: boolean;
      prunePastExceptions?: boolean;
    },
  ): RecurringRuleDto {
    return normalizeRecurringRule(recurringRule, options);
  }

  public calculateNextRecurringDate(referenceDate: Date, recurringRule: RecurringRuleDto): Date | null {
    return calculateNextRecurringDate(referenceDate, recurringRule);
  }

  public calculateFirstRecurringDate(startDate: Date, recurringRule: RecurringRuleDto): Date | null {
    return calculateFirstRecurringDate(startDate, recurringRule);
  }

  // ===========================================================================
  // 4. Series Management
  // ===========================================================================

  public async findRecurringSeries(parentRecurringId: string): Promise<TaskRecord[]> {
    if (!parentRecurringId || !Types.ObjectId.isValid(parentRecurringId)) {
      throw new BadRequestException(`ID inválido: ${parentRecurringId}`);
    }

    if (!this.tasks) {
      throw new BadRequestException('TasksRecurringService não está inicializado com o repositório');
    }

    return this.tasks.find({ recurringSeriesOf: parentRecurringId }, { sort: [['createdAt', 1]] });
  }

  public async deleteRecurringSeries(parentRecurringId: string): Promise<{ deletedCount: number }> {
    const tasks = await this.findRecurringSeries(parentRecurringId);
    let deletedCount = 0;
    const affectedProjects = new Set<string>();

    if (!this.tasks) {
      throw new BadRequestException('TasksRecurringService não está inicializado com o repositório');
    }

    for (const task of tasks) {
      const projectId = task.project;
      if (projectId) affectedProjects.add(projectId);

      const removed = await this.tasks.delete(task.id);
      if (removed) deletedCount += 1;
    }

    if (this.events) {
      for (const projectId of affectedProjects) {
        this.events.publish(
          DomainEvents.TaskDeleted,
          new TaskDeletedEvent(parentRecurringId, projectId),
        );
      }
    }

    return { deletedCount };
  }

  // ===========================================================================
  // 5. Template & Occurrence Creation
  // ===========================================================================

  public async createRecurringTemplate(createMicroTaskDto: CreateMicroTaskDto): Promise<TaskRecord> {
    const recurringRule = this.normalizeRecurringRule(createMicroTaskDto.recurringRule);
    if (!this.tasksWriteService) {
      throw new BadRequestException('TasksRecurringService não está inicializado com tasksWriteService');
    }

    const payload: CreateMicroTaskDto = {
      ...createMicroTaskDto,
      recurringRule,
      isRecurringInstance: false,
      recurringState: 'pending',
    };

    return this.tasksWriteService.createMicroTask(payload);
  }

  public async createRecurringMicroTask(createMicroTaskDto: CreateMicroTaskDto): Promise<TaskRecord> {
    const template = await this.createTemplateForRecurring(createMicroTaskDto);

    const recurringRule = this.getRecurringRuleFromTemplate(template);
    if (!recurringRule) return template;

    const referenceStart = this.getReferenceStart(createMicroTaskDto, template);
    const firstDeadline = this.computeFirstDeadline(referenceStart, recurringRule);
    if (!firstDeadline) return template;

    this.ensureTasksWriteService();

    const firstOccurrence = await this.createFirstOccurrenceFromTemplate(template, firstDeadline);
    return firstOccurrence || template;
  }

  private async createTemplateForRecurring(dto: CreateMicroTaskDto): Promise<TaskRecord> {
    const templatePayload: CreateMicroTaskDto = {
      ...dto,
      isRecurringInstance: false,
      recurringState: 'pending',
    };
    return this.createRecurringTemplate(templatePayload);
  }

  private getRecurringRuleFromTemplate(template: TaskRecord): RecurringRuleDto | undefined {
    return template.recurringRule ? this.normalizeRecurringRule(template.recurringRule) : undefined;
  }

  private getReferenceStart(dto: CreateMicroTaskDto, template: TaskRecord): Date {
    return new Date(dto.deadline || template.deadline || template.createdAt || new Date());
  }

  private computeFirstDeadline(referenceStart: Date, recurringRule: RecurringRuleDto): Date | null {
    return this.calculateFirstRecurringDate(referenceStart, recurringRule);
  }

  private ensureTasksWriteService(): void {
    if (!this.tasksWriteService) {
      throw new BadRequestException('TasksRecurringService não está inicializado com tasksWriteService');
    }
  }

  private async createFirstOccurrenceFromTemplate(
    template: TaskRecord,
    firstDeadline: Date,
  ): Promise<TaskRecord | null> {
    return this.tasksWriteService!.createTaskCore(this.buildOccurrencePayload(template, firstDeadline));
  }

  public buildOccurrencePayload(task: TaskRecord, nextDeadline: Date): RecurringTaskOccurrenceDto {
    const recurringRule = task.recurringRule
      ? this.normalizeRecurringRule(task.recurringRule)
      : undefined;
    const normalizedChecklist = normalizeChecklistFromTask(task);
    const parentRecurringId = computeParentRecurringId(task);

    return assembleOccurrencePayload({
      task,
      nextDeadline,
      recurringRule,
      normalizedChecklist,
      parentRecurringId,
    });
  }

  public async updateRecurringRule(id: string, recurringRule: RecurringRuleDto): Promise<TaskRecord> {
    if (!id || !Types.ObjectId.isValid(id)) {
      throw new BadRequestException(`ID inválido: ${id}`);
    }

    const normalized = this.normalizeRecurringRule(recurringRule);

    if (!this.tasks) {
      throw new BadRequestException('TasksRecurringService não está inicializado com o repositório');
    }

    const updatedTask = await this.tasks.update(String(id), { recurringRule: normalized });

    if (!updatedTask) throw new NotFoundException(`Task with id ${id} not found`);

    return updatedTask;
  }

  public async generateNextOccurrence(taskOrId: string | TaskRecord): Promise<TaskRecord | null> {
    const task: TaskRecord | null =
      typeof taskOrId === 'string'
        ? await (this.tasks ? this.tasks.findById(taskOrId) : null)
        : taskOrId;
    if (!task) throw new NotFoundException('Task not found');

    const recurringRule = task.recurringRule
      ? this.normalizeRecurringRule(task.recurringRule)
      : undefined;
    if (!recurringRule) return null;

    const nextDeadline = this.calculateNextRecurringDate(
      task.deadline || task.createdAt || new Date(),
      recurringRule,
    );
    if (!nextDeadline) return null;

    if (!this.tasksWriteService) {
      throw new BadRequestException('TasksRecurringService não está inicializado com tasksWriteService');
    }

    return this.tasksWriteService.createTaskCore(this.buildOccurrencePayload(task, nextDeadline));
  }
}
