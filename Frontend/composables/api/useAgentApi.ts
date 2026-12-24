// O agente que monta o plano do projeto (Fase 8, fatia 6): inicia a execução, acompanha, continua, aprova e descarta.
import { apiRequest } from './http';

const runs = (projectId: string) => `/projects/${encodeURIComponent(projectId)}/agent/runs`;
const run = (projectId: string, runId: string) => `${runs(projectId)}/${encodeURIComponent(runId)}`;

export const useAgentApi = () => ({
  /** O que falta saber antes de começar (uma chamada de IA; não grava nada). */
  questions: <T = any>(projectId: string) =>
    apiRequest<T>(`/projects/${encodeURIComponent(projectId)}/agent/questions`, {
      method: 'POST',
      body: {},
    }),

  start: <T = any>(projectId: string, body: Record<string, unknown>) =>
    apiRequest<T>(runs(projectId), { method: 'POST', body }),

  /** A execução em aberto do projeto, ou null. */
  open: <T = any>(projectId: string) => apiRequest<T | null>(`${runs(projectId)}/open`),

  /** Se a Pesquisa Profunda pode rodar agora (só confere, não gasta IA). */
  deepResearch: <T = any>(projectId: string) => apiRequest<T>(`${runs(projectId)}/deep-research`),

  get: <T = any>(projectId: string, runId: string) => apiRequest<T>(run(projectId, runId)),

  resume: <T = any>(projectId: string, runId: string, accept: boolean) =>
    apiRequest<T>(`${run(projectId, runId)}/continue`, { method: 'POST', body: { accept } }),

  approve: <T = any>(projectId: string, runId: string, body: Record<string, unknown>) =>
    apiRequest<T>(`${run(projectId, runId)}/approve`, { method: 'POST', body }),

  discard: <T = any>(projectId: string, runId: string) =>
    apiRequest<T>(`${run(projectId, runId)}/discard`, { method: 'POST', body: {} }),
});
