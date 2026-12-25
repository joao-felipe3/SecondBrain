// A aba "Fontes" do projeto (Fase 8): pesquisas da web já guardadas.
import { apiRequest } from './http';

const base = (projectId: string) => `/projects/${encodeURIComponent(projectId)}`;

export const useSourcesApi = () => ({
  web: <T = unknown>(projectId: string) => apiRequest<T>(`${base(projectId)}/sources/web`),

  /** Pesquisa o melhor método na web (modelo forte; 1 por dia; reaproveita a de até 30 dias). */
  search: <T = unknown>(projectId: string) =>
    apiRequest<T>(`${base(projectId)}/plan-research`, { method: 'POST', body: {} }),
});
