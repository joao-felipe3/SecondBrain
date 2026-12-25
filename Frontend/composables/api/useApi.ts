// composables/api/useApi.ts
// Chamadas que devolvem `{ data, error }` em vez de lançar. Passa pelo cliente único (`http.ts`, F-01): o erro é
// sempre um `ApiError` (`status`, `message` do Backend, `data`).
import { apiRequest, toApiError, type ApiError, type HttpMethod, type RequestOptions } from './http';

export interface ApiResult<T = unknown> {
  data: T | null;
  error: ApiError | null;
}

type KeepAlive = Pick<RequestOptions, 'keepalive'>;

async function settle<T>(
  path: string,
  method: HttpMethod,
  body?: unknown,
  options: KeepAlive = {},
): Promise<ApiResult<T>> {
  try {
    return { data: await apiRequest<T>(path, { ...options, method, body }), error: null };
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
  get: <T = unknown>() => settle<T>(endpoint, 'GET'),
  post: <T = unknown>(body?: unknown, options?: KeepAlive) => settle<T>(endpoint, 'POST', body, options),
  patch: <T = unknown>(body: unknown = {}, options?: KeepAlive) =>
    settle<T>(endpoint, 'PATCH', body, options),
  remove: <T = unknown>() => settle<T>(endpoint, 'DELETE'),
});

// Factory para endpoints com ID dinâmico (e.g., useApiResource('/projects'))
export const useApiResource = <T>(baseEndpoint: string) => {
  const one = (id: string | number) => useApi(`${baseEndpoint}/${id}`);

  const list = async () => {
    const { get } = useApi(baseEndpoint);
    return get<T[]>();
  };

  const create = async (body: unknown) => {
    const { post } = useApi(baseEndpoint);
    return post<T>(body);
  };

  const update = async (id: string | number, body: unknown) => {
    const { patch } = one(id);
    return patch<T>(body);
  };

  const remove = async (id: string | number) => {
    const { remove } = one(id);
    return remove();
  };

  return { list, create, update, remove };
};
