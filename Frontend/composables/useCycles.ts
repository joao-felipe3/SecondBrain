// Ciclos dos projetos (Fase 6, itens 13 a 15): encerrar com dignidade um projeto que não deu certo e ver o legado.
import { ref } from 'vue';
import { useApiFetch } from './useApiFetch';
import { getUserId } from './utils/userId';
import { notify } from './ui/useNotice';
import { scheduleCharacterRefresh } from './useCharacter';

export interface LegacyReport {
  projectName: string;
  tasksTotal: number;
  tasksDone: number;
  tasksOpen: number;
  doneSample: string[];
  focusMinutes: number;
  focusSessions: number;
  wavesTouched: number;
  xpEarned: number;
  summary: string[];
  decisions: string;
  causes: string;
  learnings: string;
}

export interface Cycle {
  _id: string;
  projectId: string;
  number: number;
  status: 'closed' | 'reopened';
  keepProgress: boolean;
  legacy: LegacyReport;
  closedAt: string;
  reopenedAt: string | null;
}

export interface CloseCycleInput {
  decisions?: string;
  causes?: string;
  learnings?: string;
  keepProgress?: boolean;
}

const serverMessage = (error: unknown): string | null => {
  const data = (error as { data?: { message?: unknown } })?.data;
  const message = Array.isArray(data?.message) ? data?.message[0] : data?.message;
  return typeof message === 'string' && message ? message : null;
};

/** O ciclo ainda encerrado de um projeto (o mais recente), ou `null`. */
export const closedCycleOf = (cycles: Cycle[]): Cycle | null =>
  cycles.find((c) => c.status === 'closed') ?? null;

export const useCycles = () => {
  // a API é pega na hora de usar (a capa do projeto monta o painel mesmo onde ela não existe, como nos testes)
  const api = () => useApiFetch();
  const cycles = ref<Cycle[]>([]);
  const loading = ref(false);
  const base = (userId: string) => `/cycles/${encodeURIComponent(userId)}`;

  const fetchCycles = async (projectId: string, userId: string = getUserId()) => {
    loading.value = true;
    try {
      cycles.value = await api().get<Cycle[]>(
        `${base(userId)}?projectId=${encodeURIComponent(projectId)}`,
      );
    } catch (error) {
      console.error('Falha ao carregar os ciclos:', error);
      cycles.value = [];
    } finally {
      loading.value = false;
    }
  };

  const closeCycle = async (projectId: string, input: CloseCycleInput, userId: string = getUserId()) => {
    try {
      const cycle = await api().post<Cycle>(
        `${base(userId)}/projects/${encodeURIComponent(projectId)}/close`,
        input,
      );
      cycles.value = [cycle, ...cycles.value];
      scheduleCharacterRefresh(0);
      return cycle;
    } catch (error) {
      notify(serverMessage(error) ?? 'Não foi possível encerrar o ciclo.', 'error');
      return null;
    }
  };

  const reopenCycle = async (cycleId: string, userId: string = getUserId()) => {
    try {
      const cycle = await api().post<Cycle>(`${base(userId)}/${encodeURIComponent(cycleId)}/reopen`);
      cycles.value = cycles.value.map((c) => (c._id === cycleId ? cycle : c));
      scheduleCharacterRefresh(0);
      return cycle;
    } catch (error) {
      notify(serverMessage(error) ?? 'Não foi possível reabrir o ciclo.', 'error');
      return null;
    }
  };

  return { cycles, loading, fetchCycles, closeCycle, reopenCycle };
};
