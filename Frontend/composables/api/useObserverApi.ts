// O observador (Fase 8): riscos, ritmo e ciclos de dependência de um projeto em andamento. Só leitura.
import { apiRequest } from './http';

export const useObserverApi = () => ({
  report: <T = unknown>(projectId: string) =>
    apiRequest<T>(`/projects/${encodeURIComponent(projectId)}/observer`),
});
