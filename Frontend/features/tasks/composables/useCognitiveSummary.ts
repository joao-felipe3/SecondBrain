import { computed, ref, type Ref } from 'vue';
import type { Task } from '~/models/Task';
import { useApiFetch } from '~/composables/useApiFetch';
import { useSuggestions } from '~/composables/useSuggestions';
import { getUserId } from '~/composables/utils/userId';

export interface CognitiveTaskItem {
  taskId: string;
  name: string;
  status: string;
  project?: string;
  priority: number;
  postponeCount: number;
  reason: string;
  urgencyScore: number;
  task: Task;
}

export interface ProjectChunk {
  chunkKey: string;
  label: string;
  taskIds: string[];
  count: number;
}

export interface ProjectChunkGroup {
  projectId: string;
  projectName: string;
  totalTasks: number;
  chunks: ProjectChunk[];
}

function getId(task: Task): string {
  return String((task as unknown as { _id?: string; id?: string })._id || task.id || '');
}

function isTemplate(task: Task): boolean {
  const t = task as unknown as {
    recurringRule?: unknown;
    isRecurringInstance?: boolean;
    parentRecurringId?: string;
  };
  return Boolean(t.recurringRule) && t.isRecurringInstance === false && !t.parentRecurringId;
}

function checklistStats(task: Task): { completed: number; total: number } {
  const list = Array.isArray(task.checklist) ? task.checklist : [];
  let completed = 0;
  for (const item of list) {
    if (item && typeof item === 'object' && (item as { completed?: boolean }).completed) {
      completed += 1;
    }
  }
  return { completed, total: list.length };
}

export function computeZeigarnikItems(tasks: Task[]): CognitiveTaskItem[] {
  const nowMs = Date.now();
  const open = (tasks || []).filter((t) => !t.isConcluded && t.status !== 'done' && !isTemplate(t));

  const scored: CognitiveTaskItem[] = open.map((task) => {
    const { completed, total } = checklistStats(task);
    const postpones = Number((task as unknown as { postponeCount?: number }).postponeCount ?? 0);
    let score = 0;
    if (task.status === 'doing') score += 50;
    if (postpones >= 1) score += Math.min(30, postpones * 12);
    if (total > 0 && completed > 0 && completed < total) score += 20;
    if ((task as unknown as { late?: boolean }).late) score += 25;
    score += Math.min(16, Number(task.priority ?? 1) * 4);
    if (task.deadline) {
      const hoursLeft = (new Date(task.deadline).getTime() - nowMs) / 3600_000;
      if (hoursLeft <= 24) score += 15;
      else if (hoursLeft <= 72) score += 8;
    }

    let reason = 'Próximo passo prioritário';
    if (task.status === 'doing') reason = 'Em andamento';
    else if (postpones >= 1) reason = `Adiada ${postpones}x`;
    else if (total > 0 && completed > 0 && completed < total) reason = `Checklist ${completed}/${total}`;
    else if ((task as unknown as { late?: boolean }).late) reason = 'Prazo vencido';

    return {
      taskId: getId(task),
      name: task.name,
      status: task.status || 'todo',
      project: task.project ? String(task.project) : undefined,
      priority: Number(task.priority ?? 1),
      postponeCount: postpones,
      reason,
      urgencyScore: score,
      task,
    };
  });

  scored.sort((a, b) => b.urgencyScore - a.urgencyScore);
  return scored;
}

export function groupTasksByProjectChunks(
  tasks: Task[],
  projects: Array<{ _id?: string; id?: string; name?: string }>,
  threshold = 7,
): ProjectChunkGroup[] {
  const open = (tasks || []).filter(
    (t) => !t.isConcluded && t.status !== 'done' && !isTemplate(t) && t.project,
  );
  const byProject = new Map<string, Task[]>();
  for (const t of open) {
    const pid = String(t.project);
    const list = byProject.get(pid) ?? [];
    list.push(t);
    byProject.set(pid, list);
  }

  const out: ProjectChunkGroup[] = [];
  for (const [projectId, list] of byProject.entries()) {
    if (list.length <= threshold) continue;
    const proj = projects.find((p) => String(p._id ?? p.id) === projectId);
    const groups = new Map<string, Task[]>();
    for (const t of list) {
      const ext = t as unknown as { waveId?: string; parentWbsNodeId?: string };
      const key = String(ext.waveId || ext.parentWbsNodeId || 'sem-etapa');
      const bucket = groups.get(key) ?? [];
      bucket.push(t);
      groups.set(key, bucket);
    }

    const projExt = proj as unknown as {
      waves?: Array<{ _id?: string; id?: string; name?: string; title?: string; waveNumber?: number }>;
    };
    const waves = Array.isArray(projExt?.waves) ? projExt.waves : [];

    let blockIndex = 0;
    const resolveChunkLabel = (chunkKey: string, bucket: Task[]): string => {
      if (chunkKey === 'sem-etapa') return 'Sem etapa';
      const wave = waves.find((w) => String(w._id ?? w.id ?? '') === chunkKey);
      if (wave) {
        return String(wave.name || wave.title || (wave.waveNumber ? `Onda ${wave.waveNumber}` : 'Onda'));
      }
      const withPath = bucket.find((t) => typeof t.wbsPath === 'string' && t.wbsPath.trim().length > 0);
      if (withPath?.wbsPath) {
        const parts = withPath.wbsPath.split(/\s*[>/|]\s*/).filter(Boolean);
        const seg = parts.length ? parts[parts.length - 1] : withPath.wbsPath.trim();
        if (seg) return seg.length > 28 ? `${seg.slice(0, 26)}…` : seg;
      }
      blockIndex += 1;
      return `Bloco ${blockIndex}`;
    };

    out.push({
      projectId,
      projectName: proj?.name || 'Projeto',
      totalTasks: list.length,
      chunks: Array.from(groups.entries()).map(([chunkKey, bucket]) => ({
        chunkKey,
        label: resolveChunkLabel(chunkKey, bucket),
        taskIds: bucket.map(getId),
        count: bucket.length,
      })),
    });
  }
  return out;
}

export function useCognitiveSummary(
  tasks: Ref<Task[]>,
  projects: Ref<Array<{ _id?: string; id?: string; name?: string }>>,
  chunkingThreshold: Ref<number>,
) {
  const { post } = useApiFetch();
  const dismissedLocal = ref<Set<string>>(new Set());

  const { isOn } = useSuggestions();
  const scoredAll = computed(() => (isOn('next-step') ? computeZeigarnikItems(tasks.value) : []));
  const zeigarnikItems = computed(() =>
    scoredAll.value.filter(
      (i) => i.status === 'doing' || i.postponeCount >= 1 || i.reason.startsWith('Checklist '),
    ),
  );
  const nextStep = computed(() => zeigarnikItems.value[0] ?? scoredAll.value[0] ?? null);
  const projectChunks = computed(() =>
    groupTasksByProjectChunks(tasks.value, projects.value, chunkingThreshold.value),
  );

  async function dismissSuggestion(key: string, cooldownHours = 24): Promise<void> {
    dismissedLocal.value = new Set([...dismissedLocal.value, key]);
    try {
      await post(`/tasks/${getUserId()}/suggestions/${encodeURIComponent(key)}/dismiss`, {
        cooldownHours,
      });
    } catch {
      // Não bloqueia a UI caso offline ou em ambiente de teste.
    }
  }

  return {
    zeigarnikItems,
    nextStep,
    projectChunks,
    dismissedLocal,
    dismissSuggestion,
  };
}
