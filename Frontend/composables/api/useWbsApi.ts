// WBS e detalhamento de onda. Antes estas chamadas iam direto pelo Axios (`useNuxtApp().$api`) dentro dos
// componentes; agora passam pelo cliente único (F-01). Todas lançam `ApiError` e devolvem o corpo da resposta.
import { apiRequest } from './http';

const project = (projectId: string) => `/projects/${encodeURIComponent(projectId)}`;
const wave = (projectId: string, waveId: string) =>
  `${project(projectId)}/waves/${encodeURIComponent(waveId)}`;

export const useWbsApi = () => ({
  getWbs: <T = unknown>(projectId: string) => apiRequest<T>(`${project(projectId)}/wbs`),

  generateWbs: <T = unknown>(projectId: string, body: Record<string, unknown>) =>
    apiRequest<T>(`${project(projectId)}/generate-wbs`, { method: 'POST', body }),

  /** Resolve o estouro de orçamento: 'normalize' reduz os pacotes ao orçamento, 'reject' descarta a WBS. */
  resolveBudget: <T = unknown>(projectId: string, body: Record<string, unknown>) =>
    apiRequest<T>(`${project(projectId)}/wbs/resolve-budget`, { method: 'POST', body }),

  validateWbs: <T = unknown>(projectId: string, nodes: unknown[]) =>
    apiRequest<T>(`${project(projectId)}/wbs/validate`, { method: 'POST', body: { nodes } }),

  saveWbs: <T = unknown>(projectId: string, nodes: unknown[]) =>
    apiRequest<T>(`${project(projectId)}/save-wbs`, { method: 'POST', body: { nodes } }),

  suggestDecomposition: <T = unknown>(projectId: string, body: Record<string, unknown>) =>
    apiRequest<T>(`${project(projectId)}/wbs/suggest-decomposition`, { method: 'POST', body }),

  auditLeafDiscrepancy: <T = unknown>(projectId: string, body: Record<string, unknown>) =>
    apiRequest<T>(`${project(projectId)}/wbs/audit-leaf-discrepancy`, { method: 'POST', body }),

  completeLeafTasks: <T = unknown>(projectId: string, body: Record<string, unknown>) =>
    apiRequest<T>(`${project(projectId)}/wbs/complete-leaf-tasks`, { method: 'POST', body }),

  waveDetailItems: <T = unknown>(projectId: string, waveId: string) =>
    apiRequest<T>(`${wave(projectId, waveId)}/detail-items`),

  generateSliceTasks: <T = unknown>(
    projectId: string,
    waveId: string,
    sliceId: string,
    body: Record<string, unknown>,
  ) =>
    apiRequest<T>(`${wave(projectId, waveId)}/slices/${encodeURIComponent(sliceId)}/generate-tasks`, {
      method: 'POST',
      body,
    }),

  commitWaveTasks: <T = unknown>(projectId: string, waveId: string, sliceHours: unknown) =>
    apiRequest<T>(`${wave(projectId, waveId)}/commit-tasks`, { method: 'POST', body: { sliceHours } }),

  /** As missões aprovadas do detalhamento, de uma vez, com as dependências automáticas. */
  saveTasksBulk: <T = unknown>(body: Record<string, unknown>) =>
    apiRequest<T>('/tasks/bulk', { method: 'POST', body }),
});
