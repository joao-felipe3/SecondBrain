// A aba "Fontes" do projeto (Fase 8): pesquisas da web já guardadas e perguntas aos materiais enviados.
import { apiRequest } from './http';

const base = (projectId: string) => `/projects/${encodeURIComponent(projectId)}`;

export const useSourcesApi = () => ({
  web: <T = any>(projectId: string) => apiRequest<T>(`${base(projectId)}/sources/web`),

  /** Pesquisa o melhor método na web (modelo forte; 1 por dia; reaproveita a de até 30 dias). */
  search: <T = any>(projectId: string) =>
    apiRequest<T>(`${base(projectId)}/plan-research`, { method: 'POST', body: {} }),

  questions: <T = any>(projectId: string) => apiRequest<T>(`${base(projectId)}/sources/questions`),

  ask: <T = any>(projectId: string, question: string) =>
    apiRequest<T>(`${base(projectId)}/sources/questions`, { method: 'POST', body: { question } }),
});
