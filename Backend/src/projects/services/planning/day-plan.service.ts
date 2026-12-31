import { Injectable, Optional } from '@nestjs/common';
import { ProjectRepository } from '../../repositories/project.repository';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';

import { TaskRepository } from '../../../tasks/repositories/task.repository';
import { TaskDependency, TaskDependencyDocument } from '../../../tasks/schemas/task-dependency.schema';
import { isMuted } from '../../../settings/muted-suggestions';
import { AlertsService } from '../../../tasks/services/monitoring';
import {
  DayPlanExplainAiService,
  type ExplainResult,
} from '../../../ai/services/tasks/day-plan-explain-ai.service';
import { GameLedgerService } from '../../../gamification/services/game-ledger.service';
import { DayEnergyService } from '../../../gamification/services/day-energy.service';
import { TrainingService } from '../../../training/training.service';
import type { TrainingDayImpact } from '../../../training/training-integration.rules';

/** O que o treino do dia muda no plano (Fase 19, item 29): a tela mostra o motivo. */
export type TrainingDayNote = Pick<TrainingDayImpact, 'avoidDeepFocusWindow'> & {
  capacityFactor: number;
};
import { EffortService, type LightDay } from '../../../gamification/services/effort.service';
import { effortFacts } from '../../../gamification/rules/effort.util';
import type { GameSettings } from '../../../gamification/game-settings.types';
import type { Settings } from '../../../settings/settings.schema';
import { SettingsService } from '../../../settings/settings.service';
import { RoutineService } from '../../../routine/routine.service';
import { inLightWeek, type LightWeekPeriod } from '../../../mirror/rules/light-week.util';
import {
  combineCapacityFactor,
  cycleDayOn,
  type CyclePeriodSchedule,
  type PlanRole,
} from '../../../mirror/rules/cycle-plan.util';
import { CyclePlanService } from '../../../mirror/services/cycle-plan.service';
import { FlowLevelingService } from '../../../mirror/services/flow-leveling.service';
import { LightWeekService } from '../../../mirror/services/light-week.service';
import { ProjectWave, ProjectWaveDocument } from '../../schemas/project-wave.schema';
import { DayPlanQueryDto } from '../../dto/day-plan.dto';
import { AbsenceCalendar } from '../../../shared/absence/absence-calendar.service';
import { userIdOr } from '../../../shared/user/default-user';
import {
  CapacitySource,
  DayPlan,
  PlanContext,
  PlanTask,
  WaveRole,
  buildDayPlan,
  MINUTES_PER_POMODORO,
  deadlineDayKey,
  remainingPomodoros,
  diffDays,
} from './day-plan.util';

/** Capacidade do dia de quem não tem rotina nem mudou as configurações. */
export const DEFAULT_CAPACITY_MINUTES = 240;

/** Id (string ou ObjectId) como texto; vazio vira `undefined`. */
const idOf = (value: unknown): string | undefined =>
  value === null || value === undefined || value === ''
    ? undefined
    : typeof value === 'string'
      ? value
      : (value as { toString(): string }).toString();

const gameSettingsOf = (settings: Settings | null): GameSettings =>
  (settings as GameSettings | null) ?? {};

interface TaskRow {
  _id: unknown;
  name?: string;
  status?: string;
  priority?: number;
  difficult?: number;
  pomodorosPlanned?: number;
  pomodorosDid?: number;
  deadline?: Date;
  isConcluded?: boolean;
  project?: unknown;
  waveId?: string;
  recurringRule?: unknown;
  isRecurringInstance?: boolean;
  parentRecurringId?: unknown;
  kind?: 'quest' | 'upkeep';
  contextTag?: string;
  themeTag?: string[];
}

interface ProjectRow {
  _id: unknown;
  deadline?: Date;
  kind?: string;
}

/**
 * Plano do dia: junta as tarefas abertas com o que as torna mais ou menos urgentes (dependências, a onda em que
 * estão e o prazo do projeto) e entrega o resultado da pontuação por regras de `day-plan.util.ts`.
 */
@Injectable()
export class DayPlanService {
  constructor(
    private readonly tasks: TaskRepository,
    private readonly projects: ProjectRepository,
    @InjectModel(ProjectWave.name) private readonly waveModel: Model<ProjectWaveDocument>,
    @InjectModel(TaskDependency.name) private readonly dependencyModel: Model<TaskDependencyDocument>,
    private readonly alerts: AlertsService,
    private readonly explainAi: DayPlanExplainAiService,
    private readonly settings: SettingsService,
    private readonly routine: RoutineService,
    private readonly absences: AbsenceCalendar,
    private readonly ledger?: GameLedgerService,
    private readonly dayEnergy?: DayEnergyService,
    private readonly effort?: EffortService,
    private readonly lightWeeks?: LightWeekService,
    private readonly cyclePlans?: CyclePlanService,
    private readonly flowLeveling?: FlowLevelingService,
    @Optional() private readonly training?: TrainingService,
  ) {}

  async getPlan(query: DayPlanQueryDto): Promise<DayPlan & { trainingDay: TrainingDayNote | null }> {
    const { tasks, context, capacitySource, trainingDay } = await this.load(query);
    return { ...buildDayPlan(tasks, context), capacitySource, trainingDay };
  }

  /**
   * "Explicar com IA": a IA conta, em linguagem simples, por que as tarefas do plano estão nessa ordem (a ordem é das
   * regras). Só roda sob demanda, só recebe nomes e razões, e respeita o interruptor de IA das configurações.
   */
  async explain(query: DayPlanQueryDto): Promise<ExplainResult> {
    const plan = await this.getPlan(query);
    const userId = userIdOr(query.userId);
    const settings = await this.settings.getSettings(userId).catch(() => null);
    const aiEnabled = settings?.dayPlanAiEnabled !== false;
    return this.explainAi.explain(
      {
        userId,
        today: query.date,
        capacityPomodoros: Math.floor(plan.capacityMinutes / MINUTES_PER_POMODORO),
        tasks: plan.top.map((item) => ({
          id: item.task.id,
          name: item.task.name,
          reasons: item.reasons,
        })),
      },
      aiEnabled,
    );
  }

  /** Um alerta por tarefa em risco e por dia (rodar de novo no mesmo dia não duplica). Devolve quantos criou. */
  async syncRiskAlerts(query: DayPlanQueryDto): Promise<{ created: number; risks: number }> {
    const plan = await this.getPlan(query);
    const tzOffset = query.tzOffsetMinutes ?? 0;
    const [y, m, d] = query.date.split('-').map(Number);
    // meia-noite local do cliente, em UTC
    const since = new Date(Date.UTC(y, m - 1, d) + tzOffset * 60_000);

    const settings = await this.settings.getSettings(userIdOr(query.userId)).catch(() => null);
    // o plano continua mostrando o que está em risco; só o alerta deixa de ser criado
    const alerting = isMuted(settings, 'risk-alerts') ? [] : plan.risks;
    let created = 0;
    for (const risk of alerting) {
      const shortDay = `${risk.suggestedDay.slice(8, 10)}/${risk.suggestedDay.slice(5, 7)}`;
      const alert = await this.alerts.createUnique(
        {
          userId: query.userId,
          taskId: risk.task.id,
          projectId: risk.task.projectId,
          type: risk.kind === 'overdue' ? 'error' : 'warning',
          message: `“${risk.task.name}”: ${risk.reason}`,
          recommendation: `Replanejar para ${shortDay}`,
        },
        since,
      );
      if (alert) created += 1;
    }
    return { created, risks: plan.risks.length };
  }

  /**
   * A capacidade do dia (Fase 9): com rotina cadastrada, é o tempo livre do dia menos a folga (a rotina vence). Sem
   * rotina, vale o que o cliente pediu ou o padrão, menos os compromissos do dia.
   */
  private async capacityOf(
    query: DayPlanQueryDto,
  ): Promise<{ minutes: number; source: CapacitySource }> {
    const [fromRoutine, [taken]] = await Promise.all([
      this.routine.capacityFor(query.userId, query.date),
      this.routine.commitmentMinutesFrom(query.userId, query.date),
    ]);
    if (fromRoutine !== null) return { minutes: fromRoutine, source: 'routine' };
    const minutes = Math.max(0, (query.capacityMinutes ?? DEFAULT_CAPACITY_MINUTES) - taken);
    return { minutes, source: query.capacityMinutes === undefined ? 'default' : 'query' };
  }

  /**
   * Modo do dia (Fase 14): Survival encolhe a capacidade de hoje e o Berserk aceito a aumenta. A semana leve (ADR-028),
   * a semana leve planejada e o dia de recuperação deliberada (Fase 15B, item 22) também a encolhem.
   */
  private async dayFactor(
    userId: string,
    date: string,
    reading: Promise<Settings | null>,
    schedulePromise?: Promise<CyclePeriodSchedule | null>,
    trainingImpactPromise?: Promise<TrainingDayImpact | null>,
  ): Promise<{ factor: number; week: LightWeekPeriod | null; schedule: CyclePeriodSchedule | null }> {
    const [mode, accepted, schedule, trainingImpact] = await Promise.all([
      reading.then((settings) =>
        this.dayEnergy ? this.dayEnergy.factorFor(userId, date, gameSettingsOf(settings)) : 1,
      ),
      this.lightWeeks?.accepted(userId),
      schedulePromise ?? this.cyclePlans?.scheduleOf(userId) ?? Promise.resolve(null),
      trainingImpactPromise ??
        (this.training
          ? this.training.getDayImpact(userId, date).catch(() => null)
          : Promise.resolve(null)),
    ]);
    const week = accepted ?? null;
    const lightFactor = week && inLightWeek(week, date) ? week.factor : 1;
    const cycleFactor = cycleDayOn(schedule, date)?.capacityFactor ?? 1;
    const trainingFactor = trainingImpact?.workCapacityFactor ?? 1;
    const reduction = Math.min(lightFactor, cycleFactor, trainingFactor);
    return { factor: combineCapacityFactor(mode, reduction), week, schedule };
  }

  /** Quanto da capacidade vale nesse dia, com o que se sabe agora. */
  async factorOn(userId: string, date: string): Promise<number> {
    return (await this.dayFactor(userId, date, this.settingsOf(userId))).factor;
  }

  /** As configurações, ou `null` se a leitura falhar: o plano sai mesmo assim. */
  private settingsOf(userId: string): Promise<Settings | null> {
    return this.settings.getSettings(userId).catch(() => null);
  }

  /** Survival, Sanidade crítica, dívida ou dia de recuperação: quais tarefas são pesadas e quais são leves. */
  private async lightDay(
    query: DayPlanQueryDto,
    rows: TaskRow[],
    tasks: PlanTask[],
    reading: Promise<Settings | null>,
    recoveryDay: boolean,
  ): Promise<LightDay | null> {
    if (!this.effort) return null;
    const userId = userIdOr(query.userId);
    const items = tasks.map((task, i) => ({
      id: task.id,
      facts: effortFacts(rows[i] as unknown as Record<string, unknown>),
      minutes: remainingPomodoros(task) * MINUTES_PER_POMODORO,
    }));
    return this.effort.lightDay(userId, query.date, gameSettingsOf(await reading), items, undefined, {
      recoveryDay,
    });
  }

  /**
   * As tarefas abertas e tudo o que o plano sabe delas; o ajuste da semana usa a mesma leitura. O que não depende das
   * tarefas é lido junto com elas, e as configurações são lidas uma vez só.
   */
  async load(query: DayPlanQueryDto): Promise<{
    tasks: PlanTask[];
    context: PlanContext;
    capacitySource: CapacitySource;
    trainingDay: TrainingDayNote | null;
  }> {
    const userId = userIdOr(query.userId);
    const reading = this.settingsOf(userId);
    const schedulePromise = this.cyclePlans?.scheduleOf(userId) ?? Promise.resolve(null);
    const trainingImpactPromise = this.training
      ? this.training.getDayImpact(userId, query.date).catch(() => null)
      : Promise.resolve(null);
    const [
      away,
      capacity,
      { factor, week, schedule },
      trainingImpact,
      cycleFocus,
      flowTarget,
      threatRadar,
      { tasks, ...fromTasks },
    ] = await Promise.all([
      this.absences.away(userId),
      this.capacityOf(query),
      this.dayFactor(userId, query.date, reading, schedulePromise, trainingImpactPromise),
      trainingImpactPromise,
      this.cycleFocus(query, reading),
      this.flowTarget(userId, reading),
      this.hasThreatRadar(userId),
      this.loadTasks(query, reading, schedulePromise),
    ]);
    const availableAfterTraining = Math.max(
      0,
      capacity.minutes - (trainingImpact?.unreservedMinutes ?? 0),
    );
    const context: PlanContext = {
      today: query.date,
      tzOffsetMinutes: query.tzOffsetMinutes ?? 0,
      capacityMinutes: capacity.minutes,
      todayCapacityMinutes: Math.round(availableAfterTraining * factor),
      lightWeek: week,
      cycleSchedule: schedule,
      cycleFocus,
      flowTarget,
      weightPercent: {
        deadline: query.weightDeadline,
        priority: query.weightPriority,
        wave: query.weightWave,
        dependencies: query.weightDependencies,
      },
      todayMax: query.todayMax,
      threatRadar,
      away,
      ...fromTasks,
    };
    const trainingDay = trainingImpact?.hasTraining
      ? {
          capacityFactor: trainingImpact.workCapacityFactor,
          avoidDeepFocusWindow: trainingImpact.avoidDeepFocusWindow,
        }
      : null;
    return { tasks, context, capacitySource: capacity.source, trainingDay };
  }

  /** As tarefas abertas e o que só se sabe a partir delas. */
  private async loadTasks(
    query: DayPlanQueryDto,
    reading: Promise<Settings | null>,
    schedulePromise: Promise<CyclePeriodSchedule | null>,
  ) {
    const [rows, schedule]: [TaskRow[], CyclePeriodSchedule | null] = await Promise.all([
      this.tasks.find({ concluded: false, done: false, shelved: false }),
      schedulePromise,
    ]);
    const recoveryDay = cycleDayOn(schedule, query.date)?.recoveryDay ?? false;

    const tasks: PlanTask[] = rows.map((row) => ({
      id: String(row._id),
      name: String(row.name ?? ''),
      status: row.status,
      priority: row.priority,
      difficult: row.difficult,
      pomodorosPlanned: row.pomodorosPlanned,
      pomodorosDid: row.pomodorosDid,
      deadline: row.deadline,
      isConcluded: row.isConcluded,
      projectId: idOf(row.project),
      waveId: row.waveId ? String(row.waveId) : undefined,
      recurringRule: row.recurringRule,
      isRecurringInstance: row.isRecurringInstance,
      parentRecurringId: idOf(row.parentRecurringId),
      kind: row.kind,
    }));

    const [lightDay, dependencies, waveRole, projectDeadlineDays] = await Promise.all([
      this.lightDay(query, rows, tasks, reading, recoveryDay),
      this.loadDependencies(tasks),
      this.loadWaveRoles(tasks),
      this.loadProjectDeadlines(tasks, query.date, query.tzOffsetMinutes ?? 0),
    ]);
    return { tasks, lightDay, ...dependencies, waveRole, projectDeadlineDays };
  }

  /** O plano de algumas semanas (Fase 15B), se a pessoa não desligou o empurrão. */
  private async cycleFocus(
    query: DayPlanQueryDto,
    reading: Promise<Settings | null>,
  ): Promise<Map<string, PlanRole> | undefined> {
    if (isMuted(await reading, 'cycle-plan')) return undefined;
    return this.cyclePlans?.focusOn(userIdOr(query.userId), query.date, query.tzOffsetMinutes ?? 0);
  }

  /** Alvo de nivelamento de Flow (Fase 16, itens 18 e 21), quando ligado e fora da zona neutra. */
  private async flowTarget(
    userId: string,
    reading: Promise<Settings | null>,
  ): Promise<PlanContext['flowTarget']> {
    if (!this.flowLeveling || isMuted(await reading, 'flow-leveling')) return null;
    const view = await this.flowLeveling.view(userId);
    if (view.zone !== 'bored' && view.zone !== 'anxious') return null;
    return {
      zone: view.zone,
      recommendedDifficulty: view.recommendedDifficulty,
      dailyGoalFactor: view.dailyGoalFactor,
      summary: view.summary,
      detail: view.whyDetail,
    };
  }

  /** A habilidade "Radar de Ameaça" está desbloqueada? */
  private async hasThreatRadar(userId: string): Promise<boolean> {
    const state = await this.ledger?.getState(userId);
    const skills = state?.extra?.unlockedSkillIds;
    return Array.isArray(skills) && skills.includes('cons_threat_radar');
  }

  /** Quem bloqueia quem: só conta predecessora que ainda está aberta. */
  private async loadDependencies(
    tasks: PlanTask[],
  ): Promise<Pick<PlanContext, 'blockedBy' | 'unlocks'>> {
    const names = new Map(tasks.map((t) => [t.id, t.name]));
    const ids = tasks.map((t) => t.id);
    const deps = ids.length
      ? await this.dependencyModel
          .find({ taskId: { $in: ids }, dependsOnTaskId: { $in: ids } })
          .lean()
          .exec()
      : [];

    const blockedBy = new Map<string, string[]>();
    const unlocks = new Map<string, number>();
    for (const dep of deps as unknown as Array<{ taskId: string; dependsOnTaskId: string }>) {
      const predecessor = names.get(String(dep.dependsOnTaskId));
      if (predecessor === undefined) continue;
      const taskId = String(dep.taskId);
      blockedBy.set(taskId, [...(blockedBy.get(taskId) ?? []), predecessor]);
      const pre = String(dep.dependsOnTaskId);
      unlocks.set(pre, (unlocks.get(pre) ?? 0) + 1);
    }
    return { blockedBy, unlocks };
  }

  /** O papel de cada onda no projeto: a atual (ativa, ou a primeira não concluída), a próxima, as distantes e as passadas. */
  private async loadWaveRoles(tasks: PlanTask[]): Promise<Map<string, WaveRole>> {
    const roles = new Map<string, WaveRole>();
    const waveIds = [...new Set(tasks.map((t) => t.waveId).filter((id): id is string => Boolean(id)))];
    if (!waveIds.length) return roles;

    const known = (await this.waveModel
      .find({ _id: { $in: waveIds } }, { projectId: 1 })
      .lean()
      .exec()) as unknown as Array<{ projectId: unknown }>;
    const projectIds = [...new Set(known.map((w) => String(w.projectId)))];
    const waves = (await this.waveModel
      .find({ projectId: { $in: projectIds } }, { projectId: 1, waveNumber: 1, status: 1 })
      .sort({ waveNumber: 1 })
      .lean()
      .exec()) as unknown as Array<{ _id: unknown; projectId: unknown; status: string }>;

    const byProject = new Map<string, typeof waves>();
    for (const wave of waves) {
      const key = String(wave.projectId);
      byProject.set(key, [...(byProject.get(key) ?? []), wave]);
    }
    for (const list of byProject.values()) {
      let current = list.findIndex((w) => w.status === 'active');
      if (current < 0) current = list.findIndex((w) => w.status !== 'completed');
      list.forEach((wave, index) => {
        const role: WaveRole =
          current < 0 || index < current
            ? 'past'
            : index === current
              ? 'current'
              : index === current + 1
                ? 'next'
                : 'future';
        roles.set(String(wave._id), role);
      });
    }
    return roles;
  }

  private async loadProjectDeadlines(
    tasks: PlanTask[],
    today: string,
    tzOffsetMinutes: number,
  ): Promise<Map<string, number>> {
    const result = new Map<string, number>();
    const projectIds = [
      ...new Set(tasks.map((t) => t.projectId).filter((id): id is string => Boolean(id))),
    ];
    if (!projectIds.length) return result;
    const projects: ProjectRow[] = await this.projects.find({ ids: projectIds.map(String) });
    for (const project of projects) {
      if (project.kind === 'routine') continue; // o Cotidiano não tem prazo de verdade
      const day = deadlineDayKey(project.deadline, tzOffsetMinutes);
      if (day) result.set(String(project._id), diffDays(today, day));
    }
    return result;
  }
}
