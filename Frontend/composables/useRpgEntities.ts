// Entidades RPG e fila de geração (Fase 10, Fatia 2): títulos medievais, Boss Gates e "Mago conjurando o portal".
import { computed, ref } from 'vue';
import { useApiFetch } from './useApiFetch';
import { getUserId } from './utils/userId';

export interface RpgGateStatus {
  unlocked: boolean;
  reasons: string[];
  progress: { sessions: number; drills: number; durability: number };
}

export interface RpgEntityView {
  _id?: string;
  taskId: string;
  projectId: string | null;
  kind: 'encounter' | 'boss' | 'dungeon';
  narrativeTitle: string;
  monsterName: string;
  monsterType: 'goblin' | 'slime' | 'golem' | 'boss';
  flavorText: string;
  maxHp: number;
  currentHp: number;
  status: 'active' | 'defeated';
  generationSource: 'ai' | 'procedural';
  gateStatus?: RpgGateStatus;
}

export interface RpgJobView {
  _id?: string;
  taskId: string;
  status: 'queued' | 'running' | 'succeeded' | 'failed';
  attempts: number;
  lastError: string | null;
}

const entitiesRef = ref<RpgEntityView[]>([]);
const jobsRef = ref<RpgJobView[]>([]);
const loadedRef = ref(false);
const conjuringTaskId = ref<string | null>(null);

export function resetRpgEntitiesState() {
  entitiesRef.value = [];
  jobsRef.value = [];
  loadedRef.value = false;
  conjuringTaskId.value = null;
}

export const useRpgEntities = () => {
  const { get, post } = useApiFetch();

  const entitiesByTaskId = computed(() => {
    const map: Record<string, RpgEntityView> = {};
    for (const e of entitiesRef.value) map[e.taskId] = e;
    return map;
  });

  const jobsByTaskId = computed(() => {
    const map: Record<string, RpgJobView> = {};
    for (const j of jobsRef.value) {
      if (!map[j.taskId]) map[j.taskId] = j;
    }
    return map;
  });

  const fetchEntities = async (userId: string = getUserId()) => {
    try {
      entitiesRef.value = await get<RpgEntityView[]>(
        `/rpg/entities/${encodeURIComponent(userId)}`,
      );
      loadedRef.value = true;
      return entitiesRef.value;
    } catch {
      return [];
    }
  };

  const fetchJobs = async (userId: string = getUserId()) => {
    try {
      jobsRef.value = await get<RpgJobView[]>(`/rpg/jobs/${encodeURIComponent(userId)}`);
      return jobsRef.value;
    } catch {
      return [];
    }
  };

  const refresh = async (userId: string = getUserId()) => {
    await Promise.all([fetchEntities(userId), fetchJobs(userId)]);
  };

  const conjureWithAi = async (taskId: string, userId: string = getUserId()) => {
    conjuringTaskId.value = taskId;
    try {
      const job = await post<RpgJobView>(
        `/rpg/entities/${encodeURIComponent(userId)}/${encodeURIComponent(taskId)}/conjure`,
        {},
      );
      jobsRef.value = [job, ...jobsRef.value.filter((j) => j.taskId !== taskId)];
      return job;
    } finally {
      conjuringTaskId.value = null;
    }
  };

  return {
    entities: entitiesRef,
    jobs: jobsRef,
    loaded: loadedRef,
    conjuringTaskId,
    entitiesByTaskId,
    jobsByTaskId,
    fetchEntities,
    fetchJobs,
    refresh,
    conjureWithAi,
  };
};
