// As chamadas do planejador (perguntas, SMART, WBS) pelo cliente HTTP único (`apiRequest`). Devolve `{ data }` e lança
// `ApiError` em qualquer falha, o formato que o planejador já esperava do antigo `$api` (Axios, removido na F-01).
import { apiRequest } from '~/composables/api/http';

export const plannerApi = {
  post: async <T = unknown>(url: string, body?: unknown): Promise<{ data: T }> => ({
    data: await apiRequest<T>(url, { method: 'POST', body }),
  }),
};
