import { Injectable, Logger } from '@nestjs/common';
import { CPMService } from './cpm.service';
import { DependencyInferenceService } from './dependency-inference.service';
import { TaskQueryService } from '../workflow/task-query.service';
import { AutoInferDependenciesDto, UpsertDependencyDto } from '../../dto';
import { envFlag, envNumber } from '../../../config/env';
import { DependencyCycleService } from './dependency-cycle.service';

/**
 * Inferência de dependências de um projeto, por folha da EAP e entre folhas (IA ou heurística), com prévia ou
 * gravação (`apply`). Saiu do `CPMController` na Fase 7 (B-01), sem mudar o comportamento.
 */
@Injectable()
export class DependencyInferenceOrchestrator {
  private readonly logger = new Logger(DependencyInferenceOrchestrator.name);

  constructor(
    private readonly cpmService: CPMService,
    private readonly tasksService: TaskQueryService,
    private readonly dependencyInference: DependencyInferenceService,
    private readonly cycles: DependencyCycleService,
  ) {}

  async run(projectId: string, body: AutoInferDependenciesDto) {
    const startedAt = Date.now();
    const requestId = `depinf_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    const strategy = body?.strategy ?? 'ai-per-leaf';
    const apply = Boolean(body?.apply);
    const maxEdgesPerLeaf = Math.max(5, Math.min(Number(body?.maxEdgesPerLeaf ?? 60), 250));
    const includeInterLeafGates =
      typeof body?.includeInterLeafGates === 'boolean'
        ? body.includeInterLeafGates
        : strategy === 'ai-per-leaf';

    const interLeafStrategy: 'none' | 'heuristic' | 'ai' = !includeInterLeafGates
      ? 'none'
      : body?.interLeafStrategy
        ? body.interLeafStrategy
        : strategy === 'ai-per-leaf'
          ? 'ai'
          : 'none';

    const maxInterLeafEdges = Math.max(2, Math.min(Number(body?.maxInterLeafEdges ?? 28), 120));

    const inferConcurrency = Math.max(1, Math.min(envNumber('CPM_DEP_INFER_CONCURRENCY') ?? 2, 6));
    const inferTimeoutMs = Math.max(
      5_000,
      Math.min(envNumber('CPM_DEP_INFER_TIMEOUT_MS') ?? 45_000, 180_000),
    );

    const withTimeout = async <T>(promise: Promise<T>, ms: number): Promise<T> => {
      let timer: NodeJS.Timeout | undefined;
      try {
        return await Promise.race([
          promise,
          new Promise<T>((_, reject) => {
            timer = setTimeout(() => reject(new Error(`Timeout após ${ms}ms`)), ms);
          }),
        ]);
      } finally {
        if (timer) clearTimeout(timer);
      }
    };

    const mapWithConcurrency = async <TIn, TOut>(
      items: TIn[],
      limit: number,
      fn: (item: TIn) => Promise<TOut>,
    ): Promise<TOut[]> => {
      const results = new Array<TOut>(items.length);
      let index = 0;
      const workers = new Array(Math.min(limit, items.length)).fill(0).map(async () => {
        while (true) {
          const i = index++;
          if (i >= items.length) break;
          results[i] = await fn(items[i]);
        }
      });
      await Promise.all(workers);
      return results;
    };

    // Fetch tasks (scoped to project)
    const tasks = await this.tasksService.findByProjectId(projectId, {
      taskIds: body?.taskIds,
      parentWbsNodeId: body?.parentWbsNodeId,
    });

    // Local interface to type the Mongoose Task Document securely
    interface ITaskDoc {
      _id?: { toString(): string } | string;
      id?: string;
      name?: string;
      title?: string;
      description?: string;
      checklist?: unknown[];
      definitionOfDone?: string;
      microTaskType?: string;
      pertExpectedMinutes?: number;
      estimatedMinutes?: number;
      parentWbsNodeId?: { toString(): string } | string;
      wbsPath?: string;
    }

    // Group by parentWbsNodeId
    const groups = new Map<string, ITaskDoc[]>();
    for (const t of tasks as unknown as ITaskDoc[]) {
      const leafId = String(t?.parentWbsNodeId ?? '').trim() || 'no-leaf';
      const arr = groups.get(leafId) ?? [];
      arr.push(t);
      groups.set(leafId, arr);
    }

    const previewByLeaf: Record<string, unknown> = {};
    let totalDeps = 0;

    this.logger.log(
      `[auto-infer] requestId=${requestId} projectId=${projectId} strategy=${strategy} apply=${apply} ` +
        `tasks=${tasks.length} maxEdgesPerLeaf=${maxEdgesPerLeaf} concurrency=${inferConcurrency} timeoutMs=${inferTimeoutMs}`,
    );

    const entries = [...groups.entries()];

    interface IDependencySuggested {
      taskId: string;
      dependsOnTaskId: string;
      relationship?: string;
      reason?: string;
      confidence?: number;
    }

    interface IInferenceTask {
      id: string;
      name: string;
      description?: string;
      checklist?: string[];
      definitionOfDone?: string;
      microTaskType?: string;
      durationMinutes: number;
    }

    interface ILeafResult {
      leafId: string;
      tasks: number;
      dependencies: IDependencySuggested[];
      durationMs: number;
      upserted: number;
      wbsPath: string;
      startGateId: string;
      endGateId: string;
      error?: string;
    }

    const leafResults: ILeafResult[] = await mapWithConcurrency(
      entries,
      inferConcurrency,
      async ([leafId, leafTasks]: [string, ITaskDoc[]]): Promise<ILeafResult> => {
        const leafStartedAt = Date.now();
        const inferenceTasks: IInferenceTask[] = leafTasks.map((t: ITaskDoc) => ({
          id: String(t?._id ?? t?.id ?? ''),
          name: String(t?.name ?? t?.title ?? 'Task'),
          description: t?.description,
          checklist: Array.isArray(t?.checklist) ? t.checklist.map((i) => String(i)) : undefined,
          definitionOfDone: t?.definitionOfDone,
          microTaskType: t?.microTaskType,
          durationMinutes: Number(t?.pertExpectedMinutes ?? t?.estimatedMinutes ?? 60),
        }));

        const leafWbsPath = String(leafTasks?.[0]?.wbsPath ?? '').trim();

        // Gate selection helpers.
        // Goal: pick gates that actually constrain the leaf graph (high outdegree / high indegree),
        // not just "short tasks"; otherwise inter-leaf edges won't propagate.
        const phaseOrder = ['prepare', 'produce', 'test', 'consolidate', 'practice'];
        const phaseOf = (raw: string | undefined): string => {
          const s = (raw ?? '').trim().toLowerCase();
          return phaseOrder.includes(s) ? s : 'produce';
        };

        const pickMinDurationInPhase = (phases: string[], fallbackFirst: boolean): string => {
          const candidates = inferenceTasks
            .filter((it: IInferenceTask) => it?.id && phases.includes(phaseOf(it.microTaskType)))
            .map((it: IInferenceTask) => ({
              id: String(it.id),
              dur: Number(it.durationMinutes ?? 60),
            }));
          if (candidates.length === 0) {
            return fallbackFirst
              ? String(inferenceTasks?.[0]?.id ?? '')
              : String(inferenceTasks?.[inferenceTasks.length - 1]?.id ?? '');
          }
          candidates.sort((a, b) => a.dur - b.dur);
          return String(candidates[0].id);
        };

        const pickGatesFromLeafGraph = (deps: IDependencySuggested[]) => {
          const ids = inferenceTasks.map((t: IInferenceTask) => String(t?.id ?? '')).filter(Boolean);
          const durById = new Map<string, number>();
          for (const t of inferenceTasks) durById.set(String(t.id), Number(t.durationMinutes ?? 60));

          const indegree = new Map<string, number>();
          const outdegree = new Map<string, number>();
          for (const id of ids) {
            indegree.set(id, 0);
            outdegree.set(id, 0);
          }

          for (const d of deps || []) {
            const taskId = String(d?.taskId ?? '').trim();
            const depId = String(d?.dependsOnTaskId ?? '').trim();
            if (!taskId || !depId) continue;
            if (!indegree.has(taskId) || !outdegree.has(depId)) continue;
            // precedence edge depId -> taskId
            indegree.set(taskId, (indegree.get(taskId) || 0) + 1);
            outdegree.set(depId, (outdegree.get(depId) || 0) + 1);
          }

          const pickMax = (m: Map<string, number>, fallback: () => string) => {
            let bestId = '';
            let bestVal = -1;
            let bestDur = Number.POSITIVE_INFINITY;
            for (const [id, val] of m.entries()) {
              const dur = durById.get(id) ?? 60;
              if (val > bestVal || (val === bestVal && dur < bestDur)) {
                bestId = id;
                bestVal = val;
                bestDur = dur;
              }
            }
            if (!bestId || bestVal <= 0) return fallback();
            return bestId;
          };

          const startFallback = () =>
            pickMinDurationInPhase(['prepare', 'produce'], true) ||
            String(inferenceTasks?.[0]?.id ?? '');
          const endFallback = () =>
            pickMinDurationInPhase(['practice', 'consolidate', 'test'], false) ||
            String(inferenceTasks?.[inferenceTasks.length - 1]?.id ?? '');

          const startGateId = pickMax(outdegree, startFallback);
          let endGateId = pickMax(indegree, endFallback);

          if (startGateId && endGateId && startGateId === endGateId) {
            // Avoid degenerate same gate; fall back for end.
            const alt = endFallback();
            if (alt && alt !== startGateId) endGateId = alt;
          }

          return {
            startGateId: String(startGateId || startFallback()),
            endGateId: String(endGateId || endFallback()),
          };
        };

        try {
          const depsPromise =
            strategy === 'heuristic-phases'
              ? Promise.resolve(this.dependencyInference.inferHeuristicPhases(inferenceTasks))
              : this.dependencyInference.inferWithAi({
                  requestId,
                  leafName: leafId,
                  wbsPath: leafWbsPath,
                  tasks: inferenceTasks,
                  maxEdges: maxEdgesPerLeaf,
                });

          const deps = (await withTimeout(depsPromise, inferTimeoutMs)) as IDependencySuggested[];

          const gates = pickGatesFromLeafGraph(Array.isArray(deps) ? deps : []);

          this.logger.log(
            `[auto-infer] requestId=${requestId} leaf=${leafId} tasks=${inferenceTasks.length} deps=${deps.length} durationMs=${
              Date.now() - leafStartedAt
            }`,
          );

          return {
            leafId,
            tasks: inferenceTasks.length,
            dependencies: deps,
            durationMs: Date.now() - leafStartedAt,
            upserted: 0,
            wbsPath: leafWbsPath,
            startGateId: gates.startGateId,
            endGateId: gates.endGateId,
          };
        } catch (err: unknown) {
          let errorMessage = 'Falha ao inferir dependências';
          if (err instanceof Error) {
            errorMessage = err.message;
          } else if (err) {
            errorMessage = typeof err === 'string' ? err : JSON.stringify(err);
          }
          const msg = errorMessage;
          this.logger.warn(`[auto-infer] requestId=${requestId} leaf=${leafId} failed: ${msg}`);
          return {
            leafId,
            tasks: inferenceTasks.length,
            dependencies: [],
            error: msg,
            durationMs: Date.now() - leafStartedAt,
            upserted: 0,
            wbsPath: leafWbsPath,
            startGateId:
              pickMinDurationInPhase(['prepare', 'produce'], true) ||
              String(inferenceTasks?.[0]?.id ?? ''),
            endGateId:
              pickMinDurationInPhase(['practice', 'consolidate', 'test'], false) ||
              String(inferenceTasks?.[inferenceTasks.length - 1]?.id ?? ''),
          };
        }
      },
    );

    for (const r of leafResults) {
      previewByLeaf[r.leafId] = {
        tasks: r.tasks,
        dependencies: r.dependencies,
        durationMs: r.durationMs,
        upserted: r.upserted,
        ...(r.wbsPath ? { wbsPath: r.wbsPath } : {}),
        ...(r.error ? { error: r.error } : {}),
      };
      totalDeps += Array.isArray(r.dependencies) ? r.dependencies.length : 0;
    }

    // Optionally add a tiny cross-leaf ordering set to avoid unrealistic global parallelism.
    // Default for IA: a second IA pass using only leaf gates (then global anti-cycle filter will keep DAG).
    // Fallback: a simple WBS-ordered gate chain.
    let interLeafMode: 'none' | 'ai' | 'heuristic' = 'none';
    let interLeafDeps: IDependencySuggested[] = [];

    const sortedLeaves = [...leafResults]
      .filter((r: ILeafResult) => r?.leafId && r.leafId !== 'no-leaf')
      .sort((a: ILeafResult, b: ILeafResult) => {
        const ap = String(a?.wbsPath ?? '');
        const bp = String(b?.wbsPath ?? '');
        if (ap && bp && ap !== bp) return ap.localeCompare(bp);
        return String(a.leafId).localeCompare(String(b.leafId));
      });

    const gateToLeaf = new Map<string, string>();
    for (const l of sortedLeaves) {
      const leafId = String(l?.leafId ?? '').trim();
      const s = String(l?.startGateId ?? '').trim();
      const e = String(l?.endGateId ?? '').trim();
      if (leafId && s) gateToLeaf.set(s, leafId);
      if (leafId && e) gateToLeaf.set(e, leafId);
    }

    const buildHeuristicGateChain = () => {
      const deps: IDependencySuggested[] = [];
      for (let i = 1; i < sortedLeaves.length; i++) {
        const prev = sortedLeaves[i - 1];
        const cur = sortedLeaves[i];
        const from = String(cur?.startGateId ?? '').trim();
        const to = String(prev?.endGateId ?? '').trim();
        if (!from || !to) continue;
        if (from === to) continue;
        deps.push({
          taskId: from,
          dependsOnTaskId: to,
          relationship: 'FINISH_TO_START',
          reason: 'Heurística: gate entre leafs (ordem WBS) para reduzir paralelismo global',
          confidence: 0.25,
        });
      }
      return deps;
    };

    if (includeInterLeafGates && interLeafStrategy !== 'none' && sortedLeaves.length >= 2) {
      if (interLeafStrategy === 'ai') {
        try {
          const leavesForAi = sortedLeaves.map((l: ILeafResult) => ({
            leafId: String(l?.leafId ?? ''),
            leafName: String(l?.leafId ?? ''),
            wbsPath: String(l?.wbsPath ?? ''),
            startGateId: String(l?.startGateId ?? ''),
            endGateId: String(l?.endGateId ?? ''),
            taskCount: Number(l?.tasks ?? 0) || undefined,
          }));

          const aiDeps = await withTimeout(
            this.dependencyInference.inferInterLeafWithAi({
              requestId,
              projectId,
              leaves: leavesForAi,
              maxEdges: maxInterLeafEdges,
            }),
            inferTimeoutMs,
          );

          this.logger.log(
            `[auto-infer] requestId=${requestId} interLeaf ai rawEdges=${Array.isArray(aiDeps) ? aiDeps.length : 0} leaves=${leavesForAi.length}`,
          );

          interLeafDeps = ((aiDeps as IDependencySuggested[]) || []).map((d: IDependencySuggested) => ({
            taskId: String(d?.taskId ?? ''),
            dependsOnTaskId: String(d?.dependsOnTaskId ?? ''),
            relationship: String(d?.relationship || 'FINISH_TO_START'),
            reason: d?.reason || 'IA: dependência entre leafs (gates) para conectar macro-fluxo',
            confidence: typeof d?.confidence === 'number' ? d.confidence : 0.35,
          }));
          interLeafMode = 'ai';
        } catch (err: unknown) {
          this.logger.warn(
            `[auto-infer] requestId=${requestId} interLeaf ai failed; falling back to heuristic. error=${
              err instanceof Error ? err.message : String(err)
            }`,
          );
          interLeafDeps = buildHeuristicGateChain();
          interLeafMode = 'heuristic';
        }
      } else if (interLeafStrategy === 'heuristic') {
        interLeafDeps = buildHeuristicGateChain();
        interLeafMode = 'heuristic';
      }

      // Ensure cross-leaf only.
      interLeafDeps = (interLeafDeps || []).filter((d: IDependencySuggested) => {
        const a = String(d?.taskId ?? '').trim();
        const b = String(d?.dependsOnTaskId ?? '').trim();
        if (!a || !b) return false;
        if (a === b) return false;
        const la = gateToLeaf.get(a);
        const lb = gateToLeaf.get(b);
        if (!la || !lb) return false;
        return la !== lb;
      });

      // If IA returned a sparse inter-leaf graph, optionally supplement with a small number
      // of deterministic edges to reduce disconnected "islands". This helps inter-leaf
      // constraints propagate meaningfully without forcing a single fully-serial chain.
      const supplementEnabled = envFlag('CPM_INTERLEAF_SUPPLEMENT', true);

      const targetChainsRaw = envNumber('CPM_INTERLEAF_TARGET_CHAINS') ?? 3;
      const targetChains = Math.max(
        1,
        Math.min(Number.isFinite(targetChainsRaw) ? Math.floor(targetChainsRaw) : 3, 6),
      );

      if (interLeafMode === 'ai' && supplementEnabled && sortedLeaves.length >= 6) {
        const edgeKey = (taskId: string, dependsOnTaskId: string) => `${taskId}<-${dependsOnTaskId}`;
        const existing = new Set<string>();
        for (const d of interLeafDeps) {
          const taskId = String(d?.taskId ?? '').trim();
          const depId = String(d?.dependsOnTaskId ?? '').trim();
          if (!taskId || !depId) continue;
          existing.add(edgeKey(taskId, depId));
        }

        // Build adjacency of gates for cycle check (precedence: dependsOn -> task)
        const gateIds = new Set<string>();
        for (const l of sortedLeaves) {
          const s = String(l?.startGateId ?? '').trim();
          const e = String(l?.endGateId ?? '').trim();
          if (s) gateIds.add(s);
          if (e) gateIds.add(e);
        }
        const adj = new Map<string, Set<string>>();
        for (const id of gateIds) adj.set(id, new Set());
        for (const d of interLeafDeps) {
          const taskId = String(d?.taskId ?? '').trim();
          const depId = String(d?.dependsOnTaskId ?? '').trim();
          if (!taskId || !depId) continue;
          if (!adj.has(depId)) continue;
          adj.get(depId)!.add(taskId);
        }

        const wouldCreateCycle = (taskId: string, dependsOnTaskId: string) => {
          const start = taskId;
          const target = dependsOnTaskId;
          const stack = [start];
          const visited = new Set<string>();
          while (stack.length) {
            const cur = stack.pop()!;
            if (cur === target) return true;
            if (visited.has(cur)) continue;
            visited.add(cur);
            const nexts = adj.get(cur);
            if (!nexts) continue;
            for (const n of nexts) stack.push(n);
          }
          return false;
        };

        // Determine how many edges we'd expect for a lightly-connected multi-chain layout.
        const minDesiredEdges = Math.max(0, sortedLeaves.length - targetChains);
        const isSparse = interLeafDeps.length < Math.floor(minDesiredEdges * 0.6);

        if (isSparse) {
          const leavesByWbs = [...sortedLeaves];

          // Partition into contiguous segments to create `targetChains` independent chains.
          const chains: ILeafResult[][] = [];
          const per = Math.ceil(leavesByWbs.length / targetChains);
          for (let c = 0; c < targetChains; c++) {
            const seg = leavesByWbs.slice(c * per, (c + 1) * per);
            if (seg.length) chains.push(seg);
          }

          let added = 0;
          for (const chain of chains) {
            for (let i = 1; i < chain.length; i++) {
              const prev = chain[i - 1];
              const cur = chain[i];
              const from = String(cur?.startGateId ?? '').trim();
              const to = String(prev?.endGateId ?? '').trim();
              if (!from || !to) continue;
              if (from === to) continue;
              const la = gateToLeaf.get(from);
              const lb = gateToLeaf.get(to);
              if (!la || !lb || la === lb) continue;

              const k = edgeKey(from, to);
              if (existing.has(k)) continue;
              if (wouldCreateCycle(from, to)) continue;

              existing.add(k);
              adj.get(to)?.add(from);
              interLeafDeps.push({
                taskId: from,
                dependsOnTaskId: to,
                relationship: 'FINISH_TO_START',
                reason: `Suplemento: trilha inter-leaf (WBS) para reduzir ilhas paralelas (chains=${targetChains})`,
                confidence: 0.15,
              });
              added++;
            }
          }

          if (added > 0) {
            this.logger.log(
              `[auto-infer] requestId=${requestId} interLeaf supplement added=${added} targetChains=${targetChains} totalInterLeaf=${interLeafDeps.length}`,
            );
          }
        }
      }

      if (interLeafMode !== 'none') {
        this.logger.log(
          `[auto-infer] requestId=${requestId} interLeaf mode=${interLeafMode} edgesAfterCrossLeafFilter=${interLeafDeps.length}`,
        );
        if (interLeafMode === 'ai' && interLeafDeps.length === 0) {
          this.logger.warn(
            `[auto-infer] requestId=${requestId} interLeaf ai produced 0 usable edges (may be overly conservative output).`,
          );
        }
      }
    }

    if (includeInterLeafGates && interLeafDeps.length > 0) {
      const bucket = interLeafMode === 'ai' ? '__inter-leaf-ai__' : '__inter-leaf-gates__';
      previewByLeaf[bucket] = {
        tasks: sortedLeaves.length,
        dependencies: interLeafDeps,
        durationMs: 0,
        upserted: 0,
      };
      totalDeps += interLeafDeps.length;
    }

    // If apply=true, apply once globally with a cycle-prevention filter across the whole project.
    let applySummary:
      | {
          attempted: number;
          accepted: number;
          rejectedCycle: number;
          skippedExisting: number;
          upserted: number;
          existingHasCycle: boolean;
          interLeafEdges: number;
        }
      | undefined;

    if (apply) {
      const allSuggested: IDependencySuggested[] = leafResults
        .flatMap((r: ILeafResult) => (Array.isArray(r.dependencies) ? r.dependencies : []))
        .concat(interLeafDeps);
      const taskIds = new Set(
        (tasks as unknown as ITaskDoc[])
          .map((t: ITaskDoc) => String(t?._id ?? t?.id ?? '').trim())
          .filter(Boolean),
      );
      const existingDeps = await this.cpmService.getDependencies(projectId);

      const existingCycle = this.cycles.findCycle(existingDeps, taskIds);

      const edgeKey = (taskId: string, dependsOnTaskId: string) => `${taskId}<-${dependsOnTaskId}`;
      const existingKeys = new Set<string>();
      for (const d of existingDeps) {
        const taskId = String(d?.taskId ?? '').trim();
        const depId = String(d?.dependsOnTaskId ?? '').trim();
        if (!taskId || !depId) continue;
        existingKeys.add(edgeKey(taskId, depId));
      }

      // precedence adjacency: dependsOn -> task
      const adj = new Map<string, Set<string>>();
      for (const id of taskIds) adj.set(id, new Set());
      for (const d of existingDeps) {
        const taskId = String(d?.taskId ?? '').trim();
        const depId = String(d?.dependsOnTaskId ?? '').trim();
        if (!taskId || !depId) continue;
        if (!taskIds.has(taskId) || !taskIds.has(depId)) continue;
        adj.get(depId)!.add(taskId);
      }

      const wouldCreateCycle = (taskId: string, dependsOnTaskId: string) => {
        // adding edge dependsOn -> task creates cycle if task reaches dependsOn already
        const start = taskId;
        const target = dependsOnTaskId;
        const stack = [start];
        const visited = new Set<string>();
        while (stack.length) {
          const cur = stack.pop()!;
          if (cur === target) return true;
          if (visited.has(cur)) continue;
          visited.add(cur);
          const nexts = adj.get(cur);
          if (!nexts) continue;
          for (const n of nexts) stack.push(n);
        }
        return false;
      };

      const accepted: UpsertDependencyDto[] = [];
      let rejectedCycle = 0;
      let skippedExisting = 0;

      for (const d of allSuggested) {
        const taskId = String(d?.taskId ?? '').trim();
        const depId = String(d?.dependsOnTaskId ?? '').trim();
        if (!taskId || !depId) continue;
        if (taskId === depId) continue;
        if (!taskIds.has(taskId) || !taskIds.has(depId)) continue;

        const k = edgeKey(taskId, depId);
        if (existingKeys.has(k)) {
          skippedExisting++;
          continue;
        }

        if (wouldCreateCycle(taskId, depId)) {
          rejectedCycle++;
          continue;
        }

        // accept
        existingKeys.add(k);
        adj.get(depId)!.add(taskId);
        accepted.push({
          taskId,
          dependsOnTaskId: depId,
          projectId,
          relationship: String(d?.relationship ?? 'FINISH_TO_START'),
          reason: String(d?.reason ?? ''),
          isAutoIdentified: true,
        });
      }

      const upserted = accepted.length > 0 ? await this.cpmService.upsertDependencies(accepted) : 0;

      applySummary = {
        attempted: allSuggested.length,
        accepted: accepted.length,
        rejectedCycle,
        skippedExisting,
        upserted,
        existingHasCycle: Boolean(existingCycle?.hasCycle),
        interLeafEdges: interLeafDeps.length,
      };

      this.logger.log(
        `[auto-infer] requestId=${requestId} applySummary attempted=${applySummary.attempted} accepted=${
          applySummary.accepted
        } rejectedCycle=${applySummary.rejectedCycle} skippedExisting=${
          applySummary.skippedExisting
        } upserted=${applySummary.upserted}`,
      );
    }

    this.logger.log(
      `[auto-infer] requestId=${requestId} done leafGroups=${groups.size} depsSuggested=${totalDeps} durationMs=${Date.now() - startedAt}`,
    );

    return {
      projectId,
      requestId,
      strategy,
      apply,
      includeInterLeafGates,
      interLeafStrategy,
      interLeafMode,
      maxInterLeafEdges,
      inferConcurrency,
      inferTimeoutMs,
      leafGroups: groups.size,
      dependenciesSuggested: totalDeps,
      previewByLeaf,
      ...(applySummary ? { applySummary } : {}),
      durationMs: Date.now() - startedAt,
      timestamp: new Date().toISOString(),
    };
  }
}
