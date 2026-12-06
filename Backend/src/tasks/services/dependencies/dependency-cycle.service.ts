import { Injectable, Logger } from '@nestjs/common';
import { CPMService } from './cpm.service';
import { TaskQueryService } from '../workflow/task-query.service';
import { TaskDependency } from '../../entities/task-dependency.entity';
import { ClearDependencyCycleDto } from '../../dto';

/**
 * Ciclos no grafo de dependências de um projeto: acha um exemplo para o diagnóstico e quebra ciclos removendo
 * arestas (por padrão só as auto-identificadas). Saiu do `CPMController` na Fase 7 (B-01), sem mudar o comportamento.
 */
@Injectable()
export class DependencyCycleService {
  private readonly logger = new Logger(DependencyCycleService.name);

  constructor(
    private readonly cpmService: CPMService,
    private readonly tasksService: TaskQueryService,
  ) {}

  findCycle(
    dependencies: TaskDependency[],
    validTaskIds?: Set<string>,
  ): {
    hasCycle: boolean;
    cycleTaskIds: string[];
    cycleEdges: Array<{
      id?: string;
      taskId: string;
      dependsOnTaskId: string;
      isAutoIdentified?: boolean;
      reason?: string;
    }>;
  } {
    const deps = Array.isArray(dependencies) ? dependencies : [];
    const adj = new Map<string, string[]>(); // taskId -> dependsOnTaskId[]
    const edgeByKey = new Map<string, TaskDependency>();
    const nodes = new Set<string>();

    for (const d of deps) {
      const taskId = String(d?.taskId ?? '').trim();
      const depId = String(d?.dependsOnTaskId ?? '').trim();
      if (!taskId || !depId) continue;
      if (validTaskIds && (!validTaskIds.has(taskId) || !validTaskIds.has(depId))) continue;
      nodes.add(taskId);
      nodes.add(depId);
      const list = adj.get(taskId) ?? [];
      list.push(depId);
      adj.set(taskId, list);
      edgeByKey.set(`${taskId}<-${depId}`, d);
    }

    const color = new Map<string, 0 | 1 | 2>();
    const parent = new Map<string, string>();

    for (const id of nodes) color.set(id, 0);

    const buildCycle = (cur: string, next: string) => {
      // cur -> next where next is currently in recursion stack
      const path: string[] = [cur];
      let p = cur;
      while (parent.has(p) && parent.get(p)! !== next) {
        p = parent.get(p)!;
        path.push(p);
        if (path.length > nodes.size + 5) break;
      }
      // Ensure we include next
      path.push(next);
      path.reverse();
      return path;
    };

    const dfs = (u: string): string[] | null => {
      color.set(u, 1);
      for (const v of adj.get(u) ?? []) {
        const c = color.get(v) ?? 0;
        if (c === 0) {
          parent.set(v, u);
          const found = dfs(v);
          if (found) return found;
        } else if (c === 1) {
          return buildCycle(u, v);
        }
      }
      color.set(u, 2);
      return null;
    };

    let cycleTaskIds: string[] = [];
    for (const id of nodes) {
      if ((color.get(id) ?? 0) === 0) {
        const found = dfs(id);
        if (found && found.length >= 2) {
          cycleTaskIds = found;
          break;
        }
      }
    }

    if (cycleTaskIds.length === 0) {
      return { hasCycle: false, cycleTaskIds: [], cycleEdges: [] };
    }

    const cycleEdges: Array<{
      id?: string;
      taskId: string;
      dependsOnTaskId: string;
      isAutoIdentified?: boolean;
      reason?: string;
    }> = [];
    for (let i = 0; i < cycleTaskIds.length - 1; i++) {
      const taskId = cycleTaskIds[i];
      const dependsOnTaskId = cycleTaskIds[i + 1];
      const doc = edgeByKey.get(`${taskId}<-${dependsOnTaskId}`) as TaskDependency & {
        _id?: { toString(): string };
      };
      cycleEdges.push({
        id: doc?._id?.toString() ?? doc?.id,
        taskId,
        dependsOnTaskId,
        isAutoIdentified: Boolean(doc?.isAutoIdentified),
        reason: doc?.reason,
      });
    }

    return { hasCycle: true, cycleTaskIds, cycleEdges };
  }

  async describe(projectId: string) {
    const tasks = await this.tasksService.findByProjectId(projectId);
    const validTaskIds = new Set(
      (tasks as unknown as Array<{ _id?: { toString(): string }; id?: string }>)
        .map((t) => String(t?._id?.toString() ?? t?.id ?? '').trim())
        .filter(Boolean),
    );
    const deps = await this.cpmService.getDependencies(projectId);
    const cycle = this.findCycle(deps, validTaskIds);
    return {
      projectId,
      hasCycle: cycle.hasCycle,
      taskCount: validTaskIds.size,
      totalDependencies: Array.isArray(deps) ? deps.length : 0,
      cycleTaskIds: cycle.cycleTaskIds,
      cycleEdges: cycle.cycleEdges,
      timestamp: new Date().toISOString(),
    };
  }

  async clear(projectId: string, body: ClearDependencyCycleDto) {
    const startedAt = Date.now();
    const mode = body?.mode ?? 'auto-only';
    const maxRemovals = Math.max(1, Math.min(Number(body?.maxRemovals ?? 25), 200));

    const tasks = await this.tasksService.findByProjectId(projectId);
    const validTaskIds = new Set(
      (tasks as unknown as Array<{ _id?: { toString(): string }; id?: string }>)
        .map((t) => String(t?._id?.toString() ?? t?.id ?? '').trim())
        .filter(Boolean),
    );

    let deps = await this.cpmService.getDependencies(projectId);
    const removedEdges: Array<{
      id?: string;
      taskId: string;
      dependsOnTaskId: string;
      isAutoIdentified?: boolean;
      reason?: string;
    }> = [];

    for (let i = 0; i < maxRemovals; i++) {
      const cycle = this.findCycle(deps, validTaskIds);
      if (!cycle.hasCycle) {
        const durationMs = Date.now() - startedAt;
        this.logger.log(
          `[cycle-clear] projectId=${projectId} mode=${mode} removed=${removedEdges.length} done durationMs=${durationMs}`,
        );
        return {
          projectId,
          cleared: removedEdges.length > 0,
          hasCycleAfter: false,
          taskCount: validTaskIds.size,
          removedEdges,
          durationMs,
          timestamp: new Date().toISOString(),
        };
      }

      const candidates =
        mode === 'all' ? cycle.cycleEdges : cycle.cycleEdges.filter((e) => e.isAutoIdentified);

      if (!candidates || candidates.length === 0) {
        const durationMs = Date.now() - startedAt;
        this.logger.warn(
          `[cycle-clear] projectId=${projectId} mode=${mode} cannotClear removed=${removedEdges.length} durationMs=${durationMs}`,
        );
        return {
          projectId,
          cleared: removedEdges.length > 0,
          hasCycleAfter: true,
          taskCount: validTaskIds.size,
          reason:
            mode === 'auto-only'
              ? 'Ciclo detectado, mas não há arestas auto-identificadas no ciclo. Use mode="all" se quiser forçar.'
              : 'Ciclo detectado, mas não há arestas removíveis.',
          removedEdges,
          cycleTaskIds: cycle.cycleTaskIds,
          cycleEdges: cycle.cycleEdges,
          durationMs,
          timestamp: new Date().toISOString(),
        };
      }

      // Remove one edge at a time to safely break cycles
      const edge = candidates[0];
      if (!edge?.id) {
        // Fallback: remove by key if id missing
        const beforeLen = deps.length;
        deps = deps.filter(
          (d: TaskDependency) =>
            !(String(d?.taskId) === edge.taskId && String(d?.dependsOnTaskId) === edge.dependsOnTaskId),
        );
        if (deps.length === beforeLen) {
          // nothing removed
          continue;
        }
        removedEdges.push(edge);
        continue;
      }

      const deleted = await this.cpmService.removeDependenciesByIds([edge.id]);
      if (deleted > 0) {
        removedEdges.push(edge);
        deps = (deps as unknown as Array<{ _id?: { toString(): string }; id?: string }>).filter(
          (d) => String(d?._id?.toString() ?? d?.id ?? '') !== String(edge.id),
        ) as unknown as TaskDependency[];
      } else {
        // If delete failed, avoid infinite loop
        break;
      }
    }

    // Max removals reached
    const finalDeps = await this.cpmService.getDependencies(projectId);
    const finalCycle = this.findCycle(finalDeps, validTaskIds);
    const durationMs = Date.now() - startedAt;
    return {
      projectId,
      cleared: removedEdges.length > 0,
      hasCycleAfter: finalCycle.hasCycle,
      taskCount: validTaskIds.size,
      removedEdges,
      cycleTaskIds: finalCycle.cycleTaskIds,
      cycleEdges: finalCycle.cycleEdges,
      durationMs,
      timestamp: new Date().toISOString(),
    };
  }
}
