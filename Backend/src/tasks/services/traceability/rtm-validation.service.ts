import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Requirement as RequirementSchema, RequirementDocument } from '../../schemas/requirement.schema';
import { Requirement } from '../../entities/requirement.entity';
import { RequirementMapper } from '../../mappers/requirement.mapper';
import { Task } from '../../entities/task.entity';
import { ProjectWave, ProjectWaveDocument } from '../../../projects/schemas/project-wave.schema';
import { WBSNodeDocument } from '../../../projects/schemas/wbs-node.schema';
import {
  ProjectProgress,
  ProjectProgressDocument,
} from '../../../projects/schemas/project-progress.schema';
import { PackageSession, packageSessions } from '../../../projects/services/strategy/utils/pace.util';
import {
  RTMValidation,
  RTMMatrixData,
  RTMRequirementData,
  RTMTaskData,
} from '../../interfaces/rtm.interface';
import { normalizeKind, levelForKind, getLinkedActions } from './utils/rtm.utils';
import { JourneyBalance, buildJourneyBalance, taskHours } from './utils/journey-balance.util';
import {
  asText,
  JourneyScope,
  ScopePackage,
  ScopeTask,
  ScopeWave,
  buildJourneyScope,
  scopeCoverage,
  wbsPackages,
} from './utils/rtm-scope.util';

// Re-export interfaces for backwards compatibility
export { RTMValidation, RTMMatrixData } from '../../interfaces/rtm.interface';

/**
 * Valida a jornada contra a WBS (escopo) e as ondas (andamento). Um item cujo pacote está numa onda
 * futura não é lacuna: no Rolling Wave as tarefas só existem para a onda atual e a seguinte.
 */
@Injectable()
export class RTMValidationService {
  private readonly logger = new Logger(RTMValidationService.name);

  constructor(
    @InjectModel(RequirementSchema.name)
    private readonly requirementModel: Model<RequirementDocument>,
    @InjectModel('WBSNode')
    private readonly wbsNodeModel: Model<WBSNodeDocument>,
    @InjectModel(ProjectWave.name)
    private readonly waveModel: Model<ProjectWaveDocument>,
    @InjectModel('Task')
    private readonly taskModel: Model<{
      _id: Types.ObjectId;
      parentWbsNodeId?: string;
      isConcluded?: boolean;
    }>,
    @InjectModel(ProjectProgress.name)
    private readonly progressModel: Model<ProjectProgressDocument>,
  ) {}

  public async validateRTM(projectId: string): Promise<RTMValidation> {
    this.logger.log(`Validating journey for project ${projectId}`);
    try {
      const requirements = await this.fetchRequirements(projectId);
      if (requirements.length === 0) {
        return {
          isValid: false,
          unmappedRequirements: [],
          dueRequirements: [],
          risks: ['Nenhum item de jornada definido para o projeto'],
          coverage: 0,
        };
      }
      const [packages, waves, tasks] = await Promise.all([
        this.fetchPackages(projectId),
        this.fetchWaves(projectId),
        this.fetchTasks(projectId),
      ]);
      const scope = this.scopeFor(requirements, packages, waves, tasks);
      return this.buildValidation(requirements, scope, packages.length);
    } catch (error: unknown) {
      const err = error as Error;
      this.logger.error(`Error validating journey: ${err.message}`);
      return {
        isValid: false,
        unmappedRequirements: [],
        dueRequirements: [],
        risks: [`Erro ao validar jornada: ${err.message}`],
        coverage: 0,
      };
    }
  }

  public async getRTMMatrix(projectId: string, tasks: Task[]): Promise<RTMMatrixData> {
    this.logger.log(`Generating journey matrix for project ${projectId}`);
    try {
      const requirements = await this.fetchRequirements(projectId);
      const [packages, waves, sessions] = await Promise.all([
        this.fetchPackages(projectId),
        this.fetchWaves(projectId),
        this.fetchSessions(projectId),
      ]);
      const scopeTasks: ScopeTask[] = tasks.map((t) => ({
        id: String(t.id ?? ''),
        parentWbsNodeId: t.parentWbsNodeId ? String(t.parentWbsNodeId) : undefined,
        isConcluded: Boolean(t.isConcluded),
      }));
      const scope = this.scopeFor(requirements, packages, waves, scopeTasks);
      const balance = this.balanceFor(requirements, scope, packages, waves, tasks, sessions);

      const matrix = new Map<string, Set<string>>();
      for (const req of requirements) matrix.set(String(req.id), new Set(getLinkedActions(req)));

      return {
        requirements: this.mapRequirementsToDTO(requirements, scope),
        tasks: this.mapTasksToDTO(tasks, packages),
        packages: packages.map((p) => ({
          id: p.id,
          name: p.name,
          path: p.path,
          estimatedHours: p.estimatedHours,
        })),
        matrix,
        validation: this.buildValidation(requirements, scope, packages.length),
        balance,
      };
    } catch (error: unknown) {
      const err = error as Error;
      this.logger.error(`Error generating journey matrix: ${err.message}`);
      return {
        requirements: [],
        tasks: [],
        packages: [],
        matrix: new Map(),
        validation: {
          isValid: false,
          unmappedRequirements: [],
          dueRequirements: [],
          risks: [`Erro ao gerar matriz: ${err.message}`],
          coverage: 0,
        },
      };
    }
  }

  /** Pacotes (folhas) da WBS do projeto. */
  public async fetchPackages(projectId: string): Promise<ScopePackage[]> {
    const nodes = await this.wbsNodeModel.find({ projectId: String(projectId) }).lean();
    return wbsPackages(
      (nodes as unknown as Array<Record<string, unknown>>).map((n) => ({
        id: String(n._id),
        name: asText(n.name),
        parentId: asText(n.parentId) || null,
        estimatedHours: Number(n.estimatedHours) || 0,
      })),
    );
  }

  // ===========================================================================
  // Helpers
  // ===========================================================================

  /** Sessões registradas à mão (contam como feito no equilíbrio da jornada). */
  private async fetchSessions(projectId: string): Promise<PackageSession[]> {
    if (!Types.ObjectId.isValid(projectId)) return [];
    const entries = await this.progressModel
      .find({ projectId: new Types.ObjectId(projectId), source: 'manual' })
      .lean();
    return packageSessions(entries);
  }

  private scopeFor(
    requirements: Requirement[],
    packages: ScopePackage[],
    waves: ScopeWave[],
    tasks: ScopeTask[],
  ): Map<string, JourneyScope> {
    return buildJourneyScope({
      requirements: requirements.map((r) => ({
        id: String(r.id),
        parentItemId: r.parentItemId ? String(r.parentItemId) : undefined,
        wbsNodeIds: r.wbsNodeIds || [],
        taskIds: getLinkedActions(r),
      })),
      packages,
      waves,
      tasks,
    });
  }

  private balanceFor(
    requirements: Requirement[],
    scope: Map<string, JourneyScope>,
    packages: ScopePackage[],
    waves: ScopeWave[],
    tasks: Task[],
    sessions: PackageSession[],
  ): JourneyBalance {
    return buildJourneyBalance({
      items: requirements.map((r) => ({
        id: String(r.id),
        description: r.description,
        kind: normalizeKind(r.kind || r.type),
        packageIds: scope.get(String(r.id))?.packageIds ?? [],
      })),
      packages,
      sessions,
      waves: waves.map((w) => ({
        waveNumber: w.waveNumber,
        status: w.status,
        slices: w.slices.map((s) => ({ wbsNodeId: s.wbsNodeId, hours: Number(s.hours) || 0 })),
      })),
      tasks: tasks.map((t) => ({
        id: String(t.id ?? ''),
        parentWbsNodeId: t.parentWbsNodeId ? String(t.parentWbsNodeId) : undefined,
        isConcluded: Boolean(t.isConcluded),
        hours: taskHours(t),
      })),
    });
  }

  private buildValidation(
    requirements: Requirement[],
    scope: Map<string, JourneyScope>,
    packageCount: number,
  ): RTMValidation {
    const { coverage, unscoped, due } = scopeCoverage(scope);
    const byId = new Map(requirements.map((r) => [String(r.id), r]));
    const risks: string[] = [];

    for (const req of requirements) {
      if (req.parentItemId && !byId.has(String(req.parentItemId))) {
        risks.push(`Item "${req.description}" aponta para um pai inexistente`);
      }
    }
    if (packageCount === 0) {
      risks.push('O projeto ainda não tem WBS: gere a EAP para rastrear a jornada contra os pacotes.');
    } else if (unscoped.length > 0) {
      risks.push(`${unscoped.length} item(ns) da jornada fora do escopo da WBS`);
    }
    const dueWaves = [...new Set(due.map((id) => scope.get(id)?.nextWave).filter(Boolean))];
    if (dueWaves.length > 0) {
      risks.push(
        `Onda(s) ${dueWaves.join(', ')} no horizonte ainda sem tarefas: detalhe-as em micro-tarefas.`,
      );
    }

    return {
      isValid: unscoped.length === 0,
      unmappedRequirements: unscoped,
      dueRequirements: due,
      risks,
      coverage,
    };
  }

  private async fetchRequirements(projectId: string): Promise<Requirement[]> {
    const docs = await this.requirementModel
      .find({ projectId })
      .sort({ hierarchyLevel: 1, createdAt: 1, _id: 1 });
    return docs.map((doc) => RequirementMapper.toDomain(doc));
  }

  private async fetchWaves(projectId: string): Promise<ScopeWave[]> {
    if (!Types.ObjectId.isValid(projectId)) return [];
    const waves = await this.waveModel
      .find({ projectId: new Types.ObjectId(projectId) })
      .sort({ waveNumber: 1 })
      .lean();
    type LeanWave = {
      waveNumber: number;
      status: ScopeWave['status'];
      slices?: Array<{ wbsNodeId?: unknown; status?: string; hours?: number }>;
    };
    return (waves as unknown as LeanWave[]).map((w) => ({
      waveNumber: Number(w.waveNumber),
      status: w.status,
      slices: (w.slices || []).map((slice) => ({
        wbsNodeId: asText(slice.wbsNodeId),
        status: slice.status === 'detailed' ? ('detailed' as const) : ('planned' as const),
        hours: Number(slice.hours) || 0,
      })),
    }));
  }

  private async fetchTasks(projectId: string): Promise<ScopeTask[]> {
    if (!Types.ObjectId.isValid(projectId)) return [];
    const tasks = await this.taskModel
      .find({ project: new Types.ObjectId(projectId) }, { parentWbsNodeId: 1, isConcluded: 1 })
      .lean();
    return (tasks as unknown as Array<Record<string, unknown>>).map((t) => ({
      id: String(t._id),
      parentWbsNodeId: asText(t.parentWbsNodeId) || undefined,
      isConcluded: Boolean(t.isConcluded),
    }));
  }

  private mapRequirementsToDTO(
    requirements: Requirement[],
    scope: Map<string, JourneyScope>,
  ): RTMRequirementData[] {
    return requirements.map((req) => {
      const kind = normalizeKind(req.kind || req.type);
      return {
        id: String(req.id ?? ''),
        description: req.description,
        type: req.type || kind,
        status: req.status,
        kind,
        parentItemId: req.parentItemId ? String(req.parentItemId) : undefined,
        hierarchyLevel: Number(req.hierarchyLevel ?? levelForKind(kind)),
        scope: scope.get(String(req.id)),
      };
    });
  }

  private mapTasksToDTO(tasks: Task[], packages: ScopePackage[]): RTMTaskData[] {
    const names = new Map(packages.map((p) => [p.id, p.name]));
    return tasks.map((task) => {
      const wbsNodeId = task.parentWbsNodeId ? String(task.parentWbsNodeId) : undefined;
      return {
        id: String(task.id ?? ''),
        name: task.name || 'Task',
        wbsNodeId,
        wbsNodeName: wbsNodeId ? names.get(wbsNodeId) || 'WBS' : 'Sem WBS',
      };
    });
  }
}
