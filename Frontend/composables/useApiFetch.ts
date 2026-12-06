// Chamadas que lançam erro (`ApiError`) em vez de devolver `{ data, error }`. Passa pelo cliente único
// (`composables/api/http.ts`, F-01).
import { apiBase, apiRequest, type RequestOptions } from './api/http';

export const useApiFetch = () => {
  const fetch = <T = unknown>(endpoint: string, options: RequestOptions = {}) =>
    apiRequest<T>(endpoint, options);

  return {
    apiBase: apiBase(),
    fetch,
    get: <T = unknown>(endpoint: string) => fetch<T>(endpoint, { method: 'GET' }),
    post: <T = unknown>(endpoint: string, body?: unknown) =>
      fetch<T>(endpoint, { method: 'POST', body }),
    patch: <T = unknown>(endpoint: string, body?: unknown) =>
      fetch<T>(endpoint, { method: 'PATCH', body }),
    remove: <T = unknown>(endpoint: string) => fetch<T>(endpoint, { method: 'DELETE' }),
  };
};
