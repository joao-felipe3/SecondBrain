import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import { RecurringRuleDto, RecurringTaskOccurrenceDto } from '../../dto/task/create-task.dto';
import { CreateMicroTaskDto } from '../../dto/task/create-micro-task.dto';
import { CreateTaskDto } from '../../dto/task/create-task.dto';
import { DomainEventBus, DomainEvents, TaskDeletedEvent } from '../../../shared/events';
import { TaskPatch, TaskRecord } from '../../domain/task.types';
import { TaskRepository } from '../../repositories/task.repository';
import {
  normalizeChecklistFromTask,
  computeParentRecurringId,
  assembleOccurrencePayload,
  normalizeRecurringRule,
  calculateNextRecurringDate,
  calculateFirstRecurringDate,
  planNextOccurrence,
  todayDateKey,
  toDateKey,
  withSeriesDay,
  carriedToWeek,
  goalFrom,
  goalOf,
  goalStart,
  atTimeOf,
  isWeeklyGoal,
  nextGoalOccurrence,
} from './utils/recurring.utils';
import {
  hasProgress,
  isSeriesTemplate,
  scheduledDateOf,
  seriesContentOf,
  seriesIdOf,
  syncLegacyTemplate,
} from './utils/habit-series.utils';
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
    const recurringRule = withSeriesDay(
      this.normalizeRecurringRule(createMicroTaskDto.recurringRule),
      createMicroTaskDto.deadline ?? new Date(),
    );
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

  /** `task` é o modelo da série; `missedBefore`, quantas datas passaram em branco antes desta. */
  public buildOccurrencePayload(
    task: TaskRecord,
    nextDeadline: Date,
    missedBefore = 0,
    goalLeft?: number,
  ): RecurringTaskOccurrenceDto {
    const recurringRule = task.recurringRule
      ? this.normalizeRecurringRule(task.recurringRule, {
          allowPastEndDate: true,
          prunePastExceptions: false,
        })
      : undefined;
    const normalizedChecklist = normalizeChecklistFromTask(task);
    const parentRecurringId = computeParentRecurringId(task);

    return assembleOccurrencePayload({
      task,
      nextDeadline,
      recurringRule,
      normalizedChecklist,
      parentRecurringId,
      missedBefore,
      goalLeft,
    });
  }

  // ===========================================================================
  // 6. Próxima ocorrência
  // ===========================================================================

  /**
   * Cria a ocorrência seguinte depois de concluir, pular ou adiar `taskOrId`. Pode ser chamada de novo sem duplicar: se
   * a série já tem uma ocorrência com data posterior, não faz nada. Série pausada ou encerrada também não gera.
   */
  public async generateNextOccurrence(taskOrId: string | TaskRecord): Promise<TaskRecord | null> {
    const task: TaskRecord | null =
      typeof taskOrId === 'string'
        ? await (this.tasks ? this.tasks.findById(taskOrId) : null)
        : taskOrId;
    if (!task) throw new NotFoundException('Task not found');
    if (!task.recurringRule) return null;

    const series = await this.findRecurringSeries(seriesIdOf(task));
    const template = await this.currentTemplate(series, task);
    if (template?.seriesStatus && template.seriesStatus !== 'active') return null;

    const source = template ?? task;
    if (isWeeklyGoal(source.recurringRule)) return this.nextOfGoal(task, series, source);

    const scheduled = scheduledDateOf(task);
    const scheduledKey = toDateKey(scheduled);
    const alreadyThere = series.some(
      (other) =>
        other.id !== task.id &&
        !isSeriesTemplate(other) &&
        toDateKey(scheduledDateOf(other)) > scheduledKey,
    );
    if (alreadyThere) return null;

    const plan = planNextOccurrence(scheduled, source.recurringRule ?? task.recurringRule, {
      todayKey: todayDateKey(),
      movedTo: task.deadline,
    });
    return plan ? this.createOccurrence(source, plan.date, plan.missed) : null;
  }

  /**
   * Meta semanal: a ocorrência feita ou pulada guarda o dia em que isso aconteceu, e a seguinte depende de quantas já
   * foram na semana. Adiar não cria outra: há sempre uma aberta só.
   */
  private async nextOfGoal(
    task: TaskRecord,
    series: TaskRecord[],
    source: TaskRecord,
  ): Promise<TaskRecord | null> {
    if (!task.isConcluded) return null;
    const todayKey = todayDateKey();
    const last = scheduledDateOf(task);
    const settled: TaskPatch = {
      ...carriedToWeek(task, todayKey),
      recurringDate: atTimeOf(todayKey, last),
    };
    await this.tasks!.update(task.id, settled);
    if (openOccurrences(series).some((other) => other.id !== task.id)) return null;

    const week = [
      ...series.filter((other) => other.id !== task.id),
      { ...task, ...settled } as TaskRecord,
    ];
    const rule = source.recurringRule!;
    const next = nextGoalOccurrence(week, rule, last, todayKey);
    return next ? this.createOccurrence(source, next.date, 0, next.goalLeft) : null;
  }

  /** As metas semanais que ficaram abertas numa semana que já fechou passam para a de hoje. Devolve quantas. */
  public async carryWeeklyGoals(todayKey: string = todayDateKey()): Promise<number> {
    const open = await this.tasks!.find({ habit: true, concluded: false, shelved: false });
    let moved = 0;
    for (const task of open) {
      if (isSeriesTemplate(task) || !isWeeklyGoal(task.recurringRule)) continue;
      const patch = carriedToWeek(task, todayKey);
      if (!patch) continue;
      await this.tasks!.update(task.id, patch);
      moved += 1;
    }
    return moved;
  }

  private createOccurrence(
    source: TaskRecord,
    date: Date,
    missed = 0,
    goalLeft?: number,
  ): Promise<TaskRecord> {
    this.ensureTasksWriteService();
    return this.tasksWriteService!.createTaskCore(
      this.buildOccurrencePayload(source, date, missed, goalLeft),
    );
  }

  /** O modelo da série (já em dia, no caso de uma série antiga); `null` se a tarefa não tem um. */
  private async currentTemplate(series: TaskRecord[], task: TaskRecord): Promise<TaskRecord | null> {
    const template = series.find((t) => t.id === seriesIdOf(task) && isSeriesTemplate(t));
    if (!template || template.id === task.id) return null;
    return syncLegacyTemplate(this.tasks!, task, template);
  }

  // ===========================================================================
  // 7. A série inteira: editar, pausar, retomar e encerrar
  // ===========================================================================

  /** Troca a regra da série: vale para o modelo e para as ocorrências abertas. As já feitas ficam como estão. */
  public async updateRecurringRule(id: string, recurringRule: RecurringRuleDto): Promise<TaskRecord> {
    const task = await this.getSeriesTask(id);
    await this.applyRule(task, recurringRule);
    return (await this.tasks!.findById(id)) ?? task;
  }

  /** Grava a regra no modelo e nas abertas. `start`: o prazo escolhido na mesma edição, se houver. */
  private async applyRule(task: TaskRecord, edited: RecurringRuleDto, start?: Date): Promise<void> {
    const series = await this.findRecurringSeries(seriesIdOf(task));
    const rule = withSeriesDay(this.editedRule(edited, task), scheduledDateOf(task));
    const before = task.recurringRule;
    const [was, is] = [isWeeklyGoal(before), isWeeklyGoal(rule)];

    let open: TaskPatch = {};
    if (is && was && goalOf(before) === goalOf(rule)) {
      rule.goalSince = before!.goalSince;
    } else if (is) {
      const from = new Date(start ?? task.deadline ?? scheduledDateOf(task));
      // a que já era da meta termina no domingo: o começo dela é hoje
      const begin = goalFrom(series, rule, was ? scheduledDateOf(task) : from, todayDateKey());
      rule.goalSince = begin.date;
      open = { ...goalStart(begin.date, rule), goalLeft: begin.goalLeft };
      // as datas em branco da regra antiga não viram semanas em falha
      if (!was) open.recurringMissedBefore = null;
    } else if (was) {
      const [scheduled, todayKey] = [scheduledDateOf(task), todayDateKey()];
      const from = toDateKey(scheduled) > todayKey ? scheduled : atTimeOf(todayKey, scheduled);
      const first = calculateFirstRecurringDate(from, rule) ?? from;
      open = {
        recurringDate: first,
        deadline: first,
        goalLeft: null,
        recurringMissedBefore: null,
      };
    }

    for (const target of series) {
      if (isSeriesTemplate(target)) await this.tasks!.update(target.id, { recurringRule: rule });
      else if (!target.isConcluded) {
        await this.tasks!.update(target.id, { ...open, recurringRule: rule });
      }
    }
  }

  /**
   * Edita toda a série: o modelo (as próximas) e as ocorrências abertas. O prazo é só da ocorrência editada, e o
   * histórico (concluídas e puladas) não muda.
   */
  public async updateSeries(id: string, changes: Partial<CreateTaskDto>): Promise<TaskRecord> {
    const { task, series, template } = await this.loadSeries(id);
    const { recurringRule, ...own } = changes;
    this.ensureTasksWriteService();
    // a regra é conferida antes de gravar qualquer coisa: uma regra inválida não deixa a série pela metade
    if (recurringRule) this.editedRule(recurringRule, task);

    const shared = seriesContentOf(own) as Partial<CreateTaskDto>;
    const others = series.filter((t) => t.id !== id && !t.isConcluded && !isSeriesTemplate(t));
    for (const target of [template, ...others]) {
      await this.tasksWriteService!.update(target.id, { ...shared });
    }

    if (recurringRule) {
      await this.applyRule(task, recurringRule, own.deadline ?? undefined);
      // a meta semanal dá o prazo da ocorrência; a folha manda o antigo de volta junto com o resto
      const [was, is] = [isWeeklyGoal(task.recurringRule), isWeeklyGoal(recurringRule)];
      const untouched =
        own.deadline && task.deadline && toDateKey(new Date(own.deadline)) === toDateKey(task.deadline);
      if (was !== is || (is && untouched)) delete own.deadline;
    }
    // por último: adiar esta ocorrência já cria a seguinte, que precisa nascer do modelo e da regra novos
    if (!task.isConcluded) await this.tasksWriteService!.update(id, { ...own });
    return (await this.tasks!.findById(id)) ?? task;
  }

  /** Pausa: nada novo nasce e a ocorrência aberta sai do jogo (sem lembrete, sem atraso) até retomar. */
  public async pauseSeries(id: string): Promise<TaskRecord> {
    const { task, series, template } = await this.loadSeries(id);
    if (template.seriesStatus === 'ended') {
      throw new BadRequestException('Este hábito foi encerrado. Retome-o antes de pausar.');
    }
    await this.tasks!.update(template.id, { seriesStatus: 'paused' });
    for (const open of openOccurrences(series)) await this.tasks!.update(open.id, { shelf: 'paused' });
    return (await this.tasks!.findById(id)) ?? task;
  }

  /**
   * Encerra a recorrência e guarda o histórico. A ocorrência aberta em que ninguém mexeu sai junto; se já havia algo
   * feito nela, fica no mural como a última.
   */
  public async endSeries(id: string): Promise<{ endedId: string; removedIds: string[] }> {
    const { series, template } = await this.loadSeries(id);
    this.ensureTasksWriteService();
    await this.tasks!.update(template.id, { seriesStatus: 'ended' });

    const removedIds: string[] = [];
    for (const open of openOccurrences(series)) {
      if (hasProgress(open)) await this.returnToGame(open);
      else if (await this.tasksWriteService!.remove(open.id)) removedIds.push(open.id);
    }
    return { endedId: template.id, removedIds };
  }

  /**
   * Retoma uma série pausada ou encerrada, de hoje em diante. As datas do intervalo não contam como falha: a sequência
   * continua de onde parou. Devolve a ocorrência aberta, ou `null` se a data final da regra já passou.
   */
  public async resumeSeries(id: string): Promise<TaskRecord | null> {
    const { series, template } = await this.loadSeries(id);
    await this.tasks!.update(template.id, { seriesStatus: 'active' });

    const todayKey = todayDateKey();
    const open = openOccurrences(series).at(-1);
    if (isWeeklyGoal(template.recurringRule)) return this.resumeGoal(series, template, open, todayKey);
    if (open) {
      await this.returnToGame(open);
      if (!open.deadline || toDateKey(open.deadline) < todayKey) {
        const plan = planNextOccurrence(scheduledDateOf(open), template.recurringRule!, { todayKey });
        if (plan) {
          const moved: TaskPatch = { deadline: plan.date, recurringDate: plan.date, late: false };
          await this.tasks!.update(open.id, moved);
        }
      }
      return this.tasks!.findById(open.id);
    }

    const last = series
      .filter((t) => !isSeriesTemplate(t))
      .sort((a, b) => scheduledDateOf(a).getTime() - scheduledDateOf(b).getTime())
      .at(-1);
    const plan = planNextOccurrence(scheduledDateOf(last ?? template), template.recurringRule!, {
      todayKey,
    });
    return plan ? this.createOccurrence(template, plan.date) : null;
  }

  /** A meta semanal volta de hoje em diante, e a semana da volta não conta como falha. */
  private async resumeGoal(
    series: TaskRecord[],
    template: TaskRecord,
    open: TaskRecord | undefined,
    todayKey: string,
  ): Promise<TaskRecord | null> {
    const last = open ?? series.filter((t) => !isSeriesTemplate(t)).at(-1) ?? template;
    const begin = goalFrom(series, template.recurringRule!, scheduledDateOf(last), todayKey);
    const rule = { ...template.recurringRule!, goalSince: begin.date };
    if (rule.endDate && toDateKey(begin.date) > toDateKey(rule.endDate)) return null;
    await this.tasks!.update(template.id, { recurringRule: rule });
    if (!open) {
      return this.createOccurrence({ ...template, recurringRule: rule }, begin.date, 0, begin.goalLeft);
    }
    await this.returnToGame(open);
    return this.tasks!.update(open.id, {
      ...goalStart(begin.date, rule),
      goalLeft: begin.goalLeft,
      recurringRule: rule,
      late: false,
    });
  }

  /** Uma data final no passado só é aceita se já era a da série (editar o nome de um hábito que terminou). */
  private editedRule(rule: RecurringRuleDto, task: TaskRecord): RecurringRuleDto {
    const before = task.recurringRule?.endDate;
    const unchanged = Boolean(
      before && rule.endDate && toDateKey(new Date(rule.endDate)) === toDateKey(before),
    );
    return this.normalizeRecurringRule(rule, { allowPastEndDate: unchanged });
  }

  private async returnToGame(open: TaskRecord): Promise<void> {
    if (open.shelf === 'paused') await this.tasks!.update(open.id, { shelf: null });
  }

  private async getSeriesTask(id: string): Promise<TaskRecord> {
    if (!id || !Types.ObjectId.isValid(id)) throw new BadRequestException(`ID inválido: ${id}`);
    if (!this.tasks) {
      throw new BadRequestException('TasksRecurringService não está inicializado com o repositório');
    }
    const task = await this.tasks.findById(id);
    if (!task) throw new NotFoundException(`Task with id ${id} not found`);
    return task;
  }

  private async loadSeries(
    id: string,
  ): Promise<{ task: TaskRecord; series: TaskRecord[]; template: TaskRecord }> {
    const task = await this.getSeriesTask(id);
    const series = await this.findRecurringSeries(seriesIdOf(task));
    // uma ocorrência já feita não reescreve o modelo; a aberta de uma série antiga, sim (ver `currentTemplate`)
    const reference =
      openOccurrences(series).at(-1) ?? series.find((t) => t.id === task.id && t.recurringDate);
    const template =
      (reference && (await this.currentTemplate(series, reference))) ||
      series.find((t) => isSeriesTemplate(t));
    if (!template) throw new NotFoundException('Esta tarefa não faz parte de um hábito recorrente.');
    return { task, series, template };
  }
}

const openOccurrences = (series: TaskRecord[]): TaskRecord[] =>
  series
    .filter((t) => !isSeriesTemplate(t) && !t.isConcluded)
    .sort((a, b) => scheduledDateOf(a).getTime() - scheduledDateOf(b).getTime());
