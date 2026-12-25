// A conversa sobre o projeto (Fase 8). Ler o histórico não gasta IA; cada mensagem gasta uma chamada.
import { apiRequest } from './http';

const path = (projectId: string) => `/projects/${encodeURIComponent(projectId)}/chat`;

export const useChatApi = () => ({
  history: <T = unknown>(projectId: string) => apiRequest<T>(path(projectId)),

  send: <T = unknown>(projectId: string, question: string, web: boolean) =>
    apiRequest<T>(path(projectId), { method: 'POST', body: { question, web } }),
});
