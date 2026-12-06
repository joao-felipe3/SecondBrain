// composables/api/useApi.ts
// Chamadas que devolvem `{ data, error }` em vez de lançar. Passa pelo cliente único (`http.ts`, F-01): o erro é
// sempre um `ApiError` (`status`, `message` do Backend, `data`).
import { apiRequest, toApiError, type ApiError, type HttpMethod } from './http';

export interface ApiResult<T = any> {
  data: T | null;
  error: ApiError | null;
}

async function settle<T>(path: string, method: HttpMethod, body?: unknown): Promise<ApiResult<T>> {
  try {
    return { data: await apiRequest<T>(path, { method, body }), error: null };
  } catch (error) {
    return { data: null, error: toApiError(error) };
  }
}

/**
 * @param endpoint Endpoint da API (ex: '/tasks')
 * @example
 * const { get, post } = useApi('/tasks');
 * const { data, error } = await get();
 */
export const useApi = (endpoint: string) => ({
  get: <T = any>() => settle<T>(endpoint, 'GET'),
  post: <T = any>(body?: unknown) => settle<T>(endpoint, 'POST', body),
  patch: <T = any>(body: unknown = {}) => settle<T>(endpoint, 'PATCH', body),
  remove: <T = any>() => settle<T>(endpoint, 'DELETE'),
});

// Factory para endpoints com ID dinâmico (e.g., useApiResource('/projects'))
export const useApiResource = (baseEndpoint: string) => {
  const one = (id: string | number) => useApi(`${baseEndpoint}/${id}`);

  const list = async () => {
    const { get } = useApi(baseEndpoint);
    return get();
  };

  const create = async (body: any) => {
    const { post } = useApi(baseEndpoint);
    return post(body);
  };

  const update = async (id: string | number, body: any) => {
    const { patch } = one(id);
    return patch(body);
  };

  const remove = async (id: string | number) => {
    const { remove } = one(id);
    return remove();
  };

  return { list, create, update, remove };
};
