import { Injectable, Logger } from '@nestjs/common';
import { TaskNode, BufferService, BufferTaskMetrics } from '../analysis';
import { CPMService } from './cpm.service';
import { TaskQueryService } from '../workflow/task-query.service';
import { TaskMetricsResponseDto } from '../../dto';

/**
 * Relatórios do caminho crítico: a análise CPM do projeto (com pulmão) e as métricas de uma tarefa.
 * Saiu do `CPMController` na Fase 7 (B-01), sem mudar o comportamento.
 */
@Injectable()
export class CriticalPathReportService {
  private readonly logger = new Logger(CriticalPathReportService.name);

  constructor(
    private readonly cpmService: CPMService,
    private readonly tasksService: TaskQueryService,
    private readonly bufferService: BufferService,
  ) {}

  async projectReport(projectId: string) {
    // Buscar todas as tarefas do projeto com suas durações PERT
    const tasks = await this.tasksService.findByProjectId(projectId);

    interface ITaskRecord {
      _id?: { toString(): string };
      id?: string;
      title?: string;
      name?: string;
      pertExpectedMinutes?: number;
      estimatedMinutes?: number;
      parentWbsNodeId?: string | { toString(): string };
      wbsPath?: string | { toString(): string };
    }

    interface IDepRecord {
      taskId?: string | { toString(): string };
      dependsOnTaskId?: string | { toString(): string };
      relationship?: string;
    }

    // Converter para TaskNode
    const taskNodes: TaskNode[] = (tasks as unknown as ITaskRecord[]).map((task) => ({
      id: task._id?.toString() || task.id || '',
      name: task.title || task.name || 'Task',
      duration: task.pertExpectedMinutes || task.estimatedMinutes || 60, // Fallback se PERT não calculado
      dependencies: [], // Será preenchido abaixo
      dependencyEdges: [],
      parentWbsNodeId: task.parentWbsNodeId ? task.parentWbsNodeId.toString() : undefined,
      wbsPath: task.wbsPath ? task.wbsPath.toString() : undefined,
    }));

    // Buscar todas as dependências do projeto
    const dependencies = await this.cpmService.getDependencies(projectId);

    // Preencher as dependências nas TaskNodes (Map para eficiência)
    const nodeById = new Map<string, TaskNode>();
    for (const n of taskNodes) nodeById.set(n.id, n);

    for (const dep of dependencies as unknown as IDepRecord[]) {
      const taskId = String(dep?.taskId ?? '').trim();
      const depId = String(dep?.dependsOnTaskId ?? '').trim();
      if (!taskId || !depId) continue;
      const taskNode = nodeById.get(taskId);
      if (taskNode) {
        taskNode.dependencies.push(depId);
        taskNode.dependencyEdges?.push({
          predecessorId: depId,
          relationship: this.cpmService.normalizeRelationship(dep?.relationship),
        });
      }
    }

    // Calcular CPM
    const analysis = this.cpmService.calculateCriticalPath(taskNodes);

    // NOVO: Calcular buffer consolidado também quando CPM é calculado
    try {
      const taskDocs = await this.tasksService.findByProjectId(projectId);

      interface ILocalTaskDoc {
        _id?: { toString(): string };
        id?: string;
        title?: string;
        name?: string;
        pertExpectedMinutes?: number;
        estimatedMinutes?: number;
        pertVariance?: number;
        variance?: number;
        parentWbsNodeId?: string | { toString(): string };
        wbsPath?: string | { toString(): string };
      }

      const taskMetrics: BufferTaskMetrics[] = (taskDocs as unknown as ILocalTaskDoc[]).map((task) => {
        const id = task._id?.toString() || task.id;
        const minutes = Number(task.pertExpectedMinutes ?? task.estimatedMinutes ?? 60);
        return {
          taskId: String(id ?? ''),
          // Keep same units used by CPM (minutes) to avoid unit mismatch with other callers.
          estimatedHours: Number(minutes ?? 0),
          variance: Number(task.pertVariance ?? task.variance ?? 0),
          isCritical: analysis.criticalPath.includes(String(id ?? '')),
        };
      });

      // Diagnóstico: contar tarefas com variança > 0
      const tasksWithVariance = taskMetrics.filter((t) => (t.variance ?? 0) > 0).length;
      const totalVariance = taskMetrics.reduce((sum, t) => sum + (t.variance ?? 0), 0);

      this.logger.log(
        `[Buffer Calc] ${tasksWithVariance}/${taskMetrics.length} tarefas com variança, variança total: ${totalVariance.toFixed(2)}`,
      );

      await this.bufferService.calculateProjectBuffer({
        projectId,
        tasks: taskMetrics,
        criticalPath: analysis.criticalPath,
      });
      this.logger.log(`Buffer recalculado para projeto ${projectId}`);
    } catch (error: unknown) {
      this.logger.warn(
        `Erro ao calcular buffer: ${error instanceof Error ? error.message : String(error)}`,
      );
      // Não falha o CPM se buffer falhar - apenas log
    }

    return {
      projectId,
      analysis: analysis,
      timestamp: new Date().toISOString(),
    };
  }

  async taskMetrics(taskId: string, projectId: string): Promise<TaskMetricsResponseDto> {
    // Buscar tarefa
    const task = await this.tasksService.findOne(taskId);

    if (!task) {
      throw new Error('Tarefa não encontrada');
    }

    interface ILocalTaskDoc {
      _id?: { toString(): string };
      id?: string;
      title?: string;
      name?: string;
      pertExpectedMinutes?: number;
      estimatedMinutes?: number;
      parentWbsNodeId?: string | { toString(): string };
      wbsPath?: string | { toString(): string };
    }

    const tDoc = task as unknown as ILocalTaskDoc;

    // Criar TaskNode e calcular métricas
    const taskNode: TaskNode = {
      id: tDoc._id?.toString() || tDoc.id || '',
      name: tDoc.title || tDoc.name || 'Task',
      duration: tDoc.pertExpectedMinutes || tDoc.estimatedMinutes || 60,
      dependencies: [],
      dependencyEdges: [],
      parentWbsNodeId: tDoc.parentWbsNodeId ? tDoc.parentWbsNodeId.toString() : undefined,
      wbsPath: tDoc.wbsPath ? tDoc.wbsPath.toString() : undefined,
    };

    // Buscar dependências
    const dependencies = await this.cpmService.getDependencies(projectId);
    const taskDeps = dependencies.filter((d) => d.taskId.toString() === taskId);
    taskNode.dependencies = taskDeps.map((d) => d.dependsOnTaskId.toString());

    interface IDepRecord {
      taskId?: string | { toString(): string };
      dependsOnTaskId?: string | { toString(): string };
      relationship?: string;
    }

    taskNode.dependencyEdges = taskDeps.map((d: unknown) => ({
      predecessorId: String((d as IDepRecord).dependsOnTaskId),
      relationship: this.cpmService.normalizeRelationship((d as IDepRecord).relationship),
    }));

    // Calcular CPM completo do projeto para ter contexto correto
    const projectTasks = await this.tasksService.findByProjectId(projectId);
    const allTaskNodes: TaskNode[] = (projectTasks as unknown as ILocalTaskDoc[]).map((t) => ({
      id: t._id?.toString() || t.id || '',
      name: t.title || t.name || 'Task',
      duration: t.pertExpectedMinutes || t.estimatedMinutes || 60,
      dependencies: [],
      dependencyEdges: [],
      parentWbsNodeId: t.parentWbsNodeId ? t.parentWbsNodeId.toString() : undefined,
      wbsPath: t.wbsPath ? t.wbsPath.toString() : undefined,
    }));
    const nodeById = new Map<string, TaskNode>();
    for (const n of allTaskNodes) nodeById.set(n.id, n);
    for (const dep of dependencies as unknown as IDepRecord[]) {
      const taskIdStr = String(dep?.taskId ?? '').trim();
      const depIdStr = String(dep?.dependsOnTaskId ?? '').trim();
      if (!taskIdStr || !depIdStr) continue;
      const node = nodeById.get(taskIdStr);
      if (node) {
        node.dependencies.push(depIdStr);
        node.dependencyEdges?.push({
          predecessorId: depIdStr,
          relationship: this.cpmService.normalizeRelationship(dep?.relationship),
        });
      }
    }

    // Calcular CPM
    const analysis = this.cpmService.calculateCriticalPath(allTaskNodes);

    // Encontrar a tarefa na análise
    const taskWithMetrics = analysis.tasksByImpact.find((t) => t.id === taskId);

    if (!taskWithMetrics) {
      throw new Error('Não foi possível calcular métricas para a tarefa');
    }

    return {
      taskId: taskWithMetrics.id,
      taskName: taskWithMetrics.name,
      earlyStart: taskWithMetrics.earlyStart ?? 0,
      earlyFinish: taskWithMetrics.earlyFinish ?? 0,
      lateStart: taskWithMetrics.lateStart ?? 0,
      lateFinish: taskWithMetrics.lateFinish ?? 0,
      slack: taskWithMetrics.slack ?? 0,
      isCritical: Boolean(taskWithMetrics.isCritical),
    };
  }
}
