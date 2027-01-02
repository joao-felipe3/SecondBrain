import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ProjectRepository } from '../../repositories/project.repository';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { ProjectWave, ProjectWaveDocument } from '../../schemas/project-wave.schema';
import { ProjectProgress, ProjectProgressDocument } from '../../schemas/project-progress.schema';
import { WBSNodeDocument } from '../../schemas/wbs-node.schema';
import type { ProjectRecord } from '../../domain/project.types';
import type { TaskRecord } from '../../../tasks/domain/task.types';
import type { TaskDependency } from '../../../tasks/entities/task-dependency.entity';
import { TaskQueryService } from '../../../tasks/services/workflow/task-query.service';
import { CPMService } from '../../../tasks/services/dependencies';
import { asText, wbsPackages } from '../../utils/wbs-packages.util';
import {
  NextSteps,
  PaceCurve,
  PaceForecast,
  PaceTask,
  buildNextSteps,
  buildPaceCurve,
  buildPaceForecast,
  estimateTaskHours,
  packageSessions,
} from './utils/pace.util';
import { DependencyMap, MapTask, buildDependencyMap } from './utils/dependency-map.util';
import { WaveSchedule, buildWaveSchedule } from './utils/wave-schedule.util';
import { YearPlan, YearlyMilestone, buildYearlyPlan } from './utils/yearly-plan.util';

export { estimateTaskHours };

export interface PaceOverview {
  forecast: PaceForecast;
  nextSteps: NextSteps;
  /** Curva S planejado × realizado (mesma base da previsão) */
  curve: PaceCurve;
}

/** O que a Academia sabe de um projeto de estudo e a previsão usa (Fase 18, item 29). */
export interface StudyLoad {
  /** Horas por semana da trilha: valem quando o projeto não tem as dele. */
  weeklyHours: number;
  /** Horas por semana que as revisões dos cartões ocupam. */
  reviewWeekly: number;
}
export type StudyLoadSource = (
  projectIds: readonly string[],
  now: Date,
) => Promise<ReadonlyMap<string, StudyLoad>>;

/** O que a previsão lê de um projeto. */
interface PaceSources {
  nodes: WBSNodeDocument[];
  waves: ProjectWave[];
  progress: ProjectProgress[];
  tasks: TaskRecord[];
  dependencies: Array<Pick<TaskDependency, 'taskId' | 'dependsOnTaskId'>>;
  study?: StudyLoad;
}

/** Separa as linhas por projeto. */
function byProject<T>(rows: readonly T[], projectOf: (row: T) => string): (id: string) => T[] {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const id = projectOf(row);
    const group = groups.get(id);
    if (group) group.push(row);
    else groups.set(id, [row]);
  }
  return (id) => groups.get(id) ?? [];
}

export interface DependencyMapWave {
  /** null = tarefas que não estão em nenhuma onda (projetos antigos) */
  waveNumber: number | null;
  label: string;
  status: 'planned' | 'active' | 'completed' | null;
  isCurrent: boolean;
  map: DependencyMap;
}

export interface DependencyMapOverview {
  waves: DependencyMapWave[];
  /** onda aberta por padrão: a atual, se tiver tarefas; senão a primeira com tarefas abertas */
  defaultWave: number | null;
}

export interface WeeklyHoursReview {
  currentWeekly: number;
  newWeekly: number;
  remainingHours: number;
  deadline: string | null;
  currentFinish: string | null;
  newFinish: string | null;
  /** prazo sugerido (fim do mês do novo término) quando o término passa do prazo atual */
  newDeadline: string | null;
  applied: boolean;
}

/** Página "Ritmo & Prazo": previsão de término do projeto inteiro e a fila de próximos passos. */
@Injectable()
export class PaceService {
  private readonly logger = new Logger(PaceService.name);

  constructor(
    private readonly projects: ProjectRepository,
    @InjectModel('WBSNode') private readonly wbsNodeModel: Model<WBSNodeDocument>,
    @InjectModel(ProjectWave.name) private readonly waveModel: Model<ProjectWaveDocument>,
    @InjectModel(ProjectProgress.name) private readonly progressModel: Model<ProjectProgressDocument>,
    private readonly tasksService: TaskQueryService,
    private readonly cpmService: CPMService,
  ) {}

  /** A Academia depende dos projetos, e não o contrário: é ela que se apresenta aqui. */
  private studySource: StudyLoadSource | null = null;
  useStudyLoads(source: StudyLoadSource): void {
    this.studySource = source;
  }

  /** Sem a Academia, a previsão sai como a de qualquer projeto. */
  private async studyLoads(ids: readonly string[], now: Date): Promise<ReadonlyMap<string, StudyLoad>> {
    try {
      return (await this.studySource?.(ids, now)) ?? new Map<string, StudyLoad>();
    } catch (error) {
      this.logger.warn(`Previsão sem o estudo da Academia: ${(error as Error)?.message}`);
      return new Map();
    }
  }

  async getOverview(projectId: string, now = new Date()): Promise<PaceOverview> {
    if (!Types.ObjectId.isValid(projectId)) throw new NotFoundException('Projeto não encontrado');
    const project = await this.projects.findById(projectId);
    if (!project) throw new NotFoundException('Projeto não encontrado');

    const [nodes, waves, progress, tasks, dependencies, loads] = await Promise.all([
      this.wbsNodeModel.find({ projectId: String(projectId) }).lean(),
      this.waveModel
        .find({ projectId: new Types.ObjectId(projectId) })
        .sort({ waveNumber: 1 })
        .lean(),
      this.progressModel.find({ projectId: new Types.ObjectId(projectId) }).lean(),
      this.tasksService.findByProjectId(projectId),
      this.cpmService.getDependencies(projectId),
      this.studyLoads([projectId], now),
    ]);
    const study = loads.get(projectId);
    return this.overviewOf(project, { nodes, waves, progress, tasks, dependencies, study }, now);
  }

  /**
   * A previsão de vários projetos já lidos, na mesma ordem: poucas consultas ao todo, e não seis por projeto. Um projeto
   * com dado quebrado vem `null` e não esconde os outros.
   */
  async getOverviews(
    projects: readonly ProjectRecord[],
    now = new Date(),
  ): Promise<Array<PaceOverview | null>> {
    if (!projects.length) return [];
    const ids = projects.map(({ id }) => id);
    const objectIds = ids.map((id) => new Types.ObjectId(id));
    const [nodes, waves, progress, tasks, dependencies, loads] = await Promise.all([
      this.wbsNodeModel.find({ projectId: { $in: ids } }).lean(),
      this.waveModel
        .find({ projectId: { $in: objectIds } })
        .sort({ waveNumber: 1 })
        .lean(),
      this.progressModel.find({ projectId: { $in: objectIds } }).lean(),
      this.tasksService.findByProjectIds(ids),
      this.cpmService.getDependenciesOf(ids),
      this.studyLoads(ids, now),
    ]);
    const nodesOf = byProject(nodes, (n) => asText(n.projectId));
    const wavesOf = byProject(waves, (w) => asText(w.projectId));
    const progressOf = byProject(progress, (e) => asText(e.projectId));
    const tasksOf = byProject(tasks, (t) => String(t.project ?? ''));
    const dependenciesOf = byProject(dependencies, (d) => String(d.projectId));
    return projects.map((project) => {
      const { id } = project;
      try {
        return this.overviewOf(
          project,
          {
            nodes: nodesOf(id),
            waves: wavesOf(id),
            progress: progressOf(id),
            tasks: tasksOf(id),
            dependencies: dependenciesOf(id),
            study: loads.get(id),
          },
          now,
        );
      } catch (error) {
        this.logger.warn(`Sem previsão para o projeto ${id}: ${(error as Error)?.message}`);
        return null;
      }
    });
  }

  private overviewOf(
    project: ProjectRecord,
    { nodes, waves, progress, tasks, dependencies, study }: PaceSources,
    now: Date,
  ): PaceOverview {
    const waveOfTask = new Map<string, number>();
    for (const w of waves) {
      for (const id of w.taskIds || []) waveOfTask.set(asText(id), w.waveNumber);
    }

    // estudo sem WBS: cada tarefa (um capítulo, por exemplo) vale como o próprio pacote
    const taskIsPackage = Boolean(study) && !nodes.length;
    const paceTasks: PaceTask[] = tasks.map((t) => {
      const id = String(t.id ?? '');
      const waveNumber = waveOfTask.get(id);
      return {
        id,
        name: t.name || 'Tarefa',
        parentWbsNodeId: taskIsPackage ? id : t.parentWbsNodeId ? String(t.parentWbsNodeId) : undefined,
        isConcluded: Boolean(t.isConcluded),
        hours: estimateTaskHours(t),
        ...(typeof t.priority === 'number' ? { priority: t.priority } : {}),
        ...(t.createdAt ? { createdAt: new Date(t.createdAt) } : {}),
        ...(waveNumber !== undefined ? { waveNumber } : {}),
      };
    });

    const smart = (project as { smartObjective?: { deadline?: Date; weeklyHours?: number } })
      .smartObjective;
    const rawDeadline = smart?.deadline ?? (project as { deadline?: Date }).deadline;
    const packages = taskIsPackage
      ? paceTasks.map(({ id, hours }) => ({ id, hours }))
      : wbsPackages(
          (nodes as unknown as Array<Record<string, unknown>>).map((n) => ({
            id: asText(n._id),
            name: asText(n.name),
            parentId: asText(n.parentId) || null,
            estimatedHours: Number(n.estimatedHours) || 0,
          })),
        ).map((p) => ({ id: p.id, hours: p.estimatedHours }));

    const progressEntries = progress.map((e) => ({
      date: new Date(e.date),
      hours: Number(e.completedHours) || 0,
    }));
    const forecast = buildPaceForecast({
      now,
      deadline: rawDeadline ? new Date(rawDeadline) : null,
      weeklyPlanned: Number(smart?.weeklyHours) || study?.weeklyHours || 0,
      reviewWeekly: study?.reviewWeekly,
      packages,
      tasks: paceTasks,
      progress: progressEntries,
      sessions: packageSessions(progress),
      waves: waves.map((w) => ({
        waveNumber: w.waveNumber,
        startDate: new Date(w.startDate),
        endDate: new Date(w.endDate),
        status: w.status,
      })),
    });

    const nextSteps = buildNextSteps(
      paceTasks,
      dependencies.map((d) => ({
        taskId: String(d.taskId),
        dependsOnTaskId: String(d.dependsOnTaskId),
      })),
    );

    const rawStart =
      (project as { startDate?: Date }).startDate ?? (waves[0] ? waves[0].startDate : undefined);
    const curve = buildPaceCurve({
      now,
      start: rawStart ? new Date(rawStart) : null,
      weeklyPlanned: forecast.weeklyPlanned,
      totalHours: forecast.totalHours,
      progress: progressEntries,
      weeklyActual: forecast.weeklyActual,
    });

    return { forecast, nextSteps, curve };
  }

  /** "Mapa de Dependências": por onda, quem depende de quem, o que está liberado e os gargalos. */
  async getDependencyMap(projectId: string): Promise<DependencyMapOverview> {
    if (!Types.ObjectId.isValid(projectId)) throw new NotFoundException('Projeto não encontrado');
    const project = await this.projects.findById(projectId);
    if (!project) throw new NotFoundException('Projeto não encontrado');

    const [nodes, waves, tasks, dependencies] = await Promise.all([
      this.wbsNodeModel.find({ projectId: String(projectId) }).lean(),
      this.waveModel
        .find({ projectId: new Types.ObjectId(projectId) })
        .sort({ waveNumber: 1 })
        .lean(),
      this.tasksService.findByProjectId(projectId),
      this.cpmService.getDependencies(projectId),
    ]);

    const nodeName = new Map(
      (nodes as unknown as Array<Record<string, unknown>>).map((n) => [asText(n._id), asText(n.name)]),
    );
    const mapTasks: MapTask[] = tasks.map((t) => {
      const packageName =
        (t.parentWbsNodeId && nodeName.get(String(t.parentWbsNodeId))) ||
        (t.wbsPath ? String(t.wbsPath).split('>').pop()?.trim() : undefined);
      return {
        id: String(t.id ?? ''),
        name: t.name || 'Tarefa',
        hours: estimateTaskHours(t),
        isConcluded: Boolean(t.isConcluded),
        ...(typeof t.priority === 'number' ? { priority: t.priority } : {}),
        ...(t.createdAt ? { createdAt: new Date(t.createdAt) } : {}),
        ...(packageName ? { packageName } : {}),
      };
    });
    const deps = dependencies.map((d) => ({
      taskId: String(d.taskId),
      dependsOnTaskId: String(d.dependsOnTaskId),
    }));

    const current =
      waves.find((w) => w.status === 'active') ?? waves.find((w) => w.status !== 'completed');
    const byId = new Map(mapTasks.map((t) => [t.id, t]));
    const assigned = new Set<string>();
    const result: DependencyMapWave[] = [];
    for (const w of waves) {
      const scope = (w.taskIds || [])
        .map((id) => byId.get(asText(id)))
        .filter((t): t is MapTask => !!t && !assigned.has(t.id));
      scope.forEach((t) => assigned.add(t.id));
      if (scope.length === 0) continue;
      result.push({
        waveNumber: w.waveNumber,
        label: `Onda ${w.waveNumber}`,
        status: w.status,
        isCurrent: current?.waveNumber === w.waveNumber,
        map: buildDependencyMap(scope, mapTasks, deps),
      });
    }
    const loose = mapTasks.filter((t) => !assigned.has(t.id));
    if (loose.length > 0) {
      result.push({
        waveNumber: null,
        label: waves.length > 0 ? 'Fora das ondas' : 'Todas as tarefas',
        status: null,
        isCurrent: false,
        map: buildDependencyMap(loose, mapTasks, deps),
      });
    }

    const preferred =
      result.find((w) => w.isCurrent) ??
      result.find((w) => w.map.totals.doneTasks < w.map.totals.tasks) ??
      result[0];
    return { waves: result, defaultWave: preferred ? preferred.waveNumber : null };
  }
  /** "Cronograma de Ondas": ondas no tempo, marcos (prazo, data pedida, término previsto) e a onda atual */
  async getSchedule(projectId: string, now = new Date()): Promise<WaveSchedule> {
    const { forecast } = await this.getOverview(projectId, now);
    const [project, waves, tasks] = await Promise.all([
      this.projects.findById(projectId),
      this.waveModel
        .find({ projectId: new Types.ObjectId(projectId) })
        .sort({ waveNumber: 1 })
        .lean(),
      this.tasksService.findByProjectId(projectId),
    ]);

    const smart = (
      project as {
        smartObjective?: { requestedDeadline?: Date; deadlineAdjusted?: boolean };
      } | null
    )?.smartObjective;
    const toDate = (v: string | Date | null | undefined) => (v ? new Date(v) : null);

    return buildWaveSchedule({
      now,
      waves: waves.map((w) => ({
        waveNumber: w.waveNumber,
        startDate: new Date(w.startDate),
        endDate: new Date(w.endDate),
        status: w.status,
        taskIds: (w.taskIds || []).map((id) => asText(id)),
        slices: (w.slices || []).map((sl) => ({
          packageName: sl.packageName,
          goal: sl.goal,
          hours: Number(sl.hours) || 0,
          sliceIndex: sl.sliceIndex,
          sliceCount: sl.sliceCount,
          status: sl.status,
          taskIds: (sl.taskIds || []).map((id) => asText(id)),
        })),
      })),
      tasks: tasks.map((t) => ({
        id: String(t.id ?? ''),
        hours: estimateTaskHours(t),
        isConcluded: Boolean(t.isConcluded),
      })),
      deadline: toDate(forecast.deadline),
      milestone: smart?.deadlineAdjusted ? toDate(smart.requestedDeadline) : null,
      finishPlanned: toDate(forecast.finishAtPlannedPace),
      finishActual: toDate(forecast.finishAtActualPace),
    });
  }
  /** "Metas por Ano": horas planejadas × feitas por ano, pacotes, marcos e a meta escrita de cada ano */
  async getYearlyPlan(projectId: string, now = new Date()): Promise<YearPlan[]> {
    if (!Types.ObjectId.isValid(projectId)) throw new NotFoundException('Projeto não encontrado');
    const project = await this.projects.findById(projectId);
    if (!project) throw new NotFoundException('Projeto não encontrado');
    const [waves, progress] = await Promise.all([
      this.waveModel
        .find({ projectId: new Types.ObjectId(projectId) })
        .sort({ waveNumber: 1 })
        .lean(),
      this.progressModel.find({ projectId: new Types.ObjectId(projectId) }).lean(),
    ]);

    const p = project as {
      deadline?: Date;
      yearlyGoals?: Array<{ year: number; goal: string }>;
      smartObjective?: { deadline?: Date; requestedDeadline?: Date; deadlineAdjusted?: boolean };
    };
    const milestones: YearlyMilestone[] = [];
    const deadline = p.smartObjective?.deadline ?? p.deadline;
    if (deadline) milestones.push({ date: new Date(deadline), label: 'Prazo final do objetivo' });
    if (p.smartObjective?.deadlineAdjusted && p.smartObjective.requestedDeadline) {
      milestones.push({
        date: new Date(p.smartObjective.requestedDeadline),
        label: 'Data pedida (marco)',
      });
    }

    return buildYearlyPlan({
      now,
      waves: waves.map((w) => ({
        waveNumber: w.waveNumber,
        startDate: new Date(w.startDate),
        endDate: new Date(w.endDate),
        slices: (w.slices || []).map((sl) => ({
          packageName: sl.packageName,
          hours: Number(sl.hours) || 0,
        })),
      })),
      progress: progress.map((e) => ({ date: new Date(e.date), hours: Number(e.completedHours) || 0 })),
      milestones,
      goals: p.yearlyGoals || [],
    });
  }

  /** Grava (ou apaga, com texto vazio) a meta de um ano */
  async setYearlyGoal(projectId: string, year: number, goal: string): Promise<YearPlan[]> {
    if (!Types.ObjectId.isValid(projectId)) throw new NotFoundException('Projeto não encontrado');
    if (!Number.isInteger(year) || year < 2000 || year > 2200) {
      throw new BadRequestException('Ano inválido');
    }
    const text = String(goal || '').trim();
    if (!(await this.projects.exists(projectId))) throw new NotFoundException('Projeto não encontrado');
    await this.projects.setYearlyGoal(projectId, year, text || null);
    return this.getYearlyPlan(projectId);
  }
  /** Efeito de mudar as horas por semana no término; com `apply`, grava no SMART (e no prazo) */
  async reviewWeeklyHours(
    projectId: string,
    input: { weeklyHours: number; updateDeadline?: boolean; apply?: boolean },
    now = new Date(),
  ): Promise<WeeklyHoursReview> {
    const { forecast } = await this.getOverview(projectId, now);
    const finishAt = (weekly: number) =>
      weekly > 0 && forecast.remainingHours > 0
        ? new Date(now.getTime() + (forecast.remainingHours / weekly) * 7 * 24 * 60 * 60 * 1000)
        : null;
    const newFinish = finishAt(input.weeklyHours);
    const deadline = forecast.deadline ? new Date(forecast.deadline) : null;
    // fim do mês do novo término, só quando ele passa do prazo atual
    const suggested =
      newFinish && deadline && newFinish > deadline
        ? new Date(Date.UTC(newFinish.getUTCFullYear(), newFinish.getUTCMonth() + 1, 0, 12))
        : null;

    let applied = false;
    if (input.apply) {
      const project = await this.projects.findById(projectId);
      const smart = project?.smartObjective;
      if (!smart) {
        throw new BadRequestException('Defina o objetivo SMART antes de rever as horas por semana.');
      }
      const moveDeadline = Boolean(input.updateDeadline && suggested);
      await this.projects.update(projectId, {
        smartObjective: {
          ...smart,
          weeklyHours: input.weeklyHours,
          ...(moveDeadline ? { deadline: suggested as Date } : {}),
        },
        ...(moveDeadline ? { deadline: suggested } : {}),
      });
      applied = true;
    }

    return {
      currentWeekly: forecast.weeklyPlanned,
      newWeekly: input.weeklyHours,
      remainingHours: forecast.remainingHours,
      deadline: forecast.deadline,
      currentFinish: forecast.finishAtPlannedPace,
      newFinish: newFinish ? newFinish.toISOString() : null,
      newDeadline: suggested ? suggested.toISOString() : null,
      applied,
    };
  }
}
