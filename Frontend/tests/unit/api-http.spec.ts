import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiErrorMessage, apiRequest, isAbortError, toApiError } from '~/composables/api/http';
import { useApi } from '~/composables/api/useApi';
import { useApiFetch } from '~/composables/useApiFetch';
import { CLIENT_ID, CLIENT_ID_HEADER } from '~/composables/live/clientId';

/** Erro como o `$fetch` lança quando o servidor responde com falha. */
const fetchError = (statusCode: number, data: unknown) =>
  Object.assign(new Error(`[POST] "/x": ${statusCode}`), { statusCode, data });

describe('cliente HTTP único (F-01)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('monta a URL na base da API e só a gravação leva a aba', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal('$fetch', fetchMock);

    await apiRequest('/tasks');
    await apiRequest('tasks/1', { method: 'PATCH', body: { name: 'x' } });

    expect(fetchMock.mock.calls[0]![0]).toBe('http://localhost:3000/tasks');
    expect(fetchMock.mock.calls[0]![1].headers).toEqual({});
    expect(fetchMock.mock.calls[1]![0]).toBe('http://localhost:3000/tasks/1');
    expect(fetchMock.mock.calls[1]![1]).toMatchObject({
      method: 'PATCH',
      body: { name: 'x' },
      headers: { [CLIENT_ID_HEADER]: CLIENT_ID },
    });
  });

  it('toda falha vira ApiError com o status e a mensagem do Backend', async () => {
    vi.stubGlobal(
      '$fetch',
      vi.fn().mockRejectedValue(fetchError(404, { message: 'Tarefa não encontrada' })),
    );
    const error = await apiRequest('/tasks/1').catch((e) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 404, message: 'Tarefa não encontrada' });
  });

  it('a lista de problemas do ValidationPipe vira um texto só', () => {
    const error = toApiError(
      fetchError(400, { message: ['name is required', 'priority must be a number'] }),
    );
    expect(error.message).toBe('name is required; priority must be a number');
  });

  it('sem resposta do servidor o status é 0', () => {
    expect(toApiError(new TypeError('fetch failed'))).toMatchObject({ status: 0, serverMessage: null });
  });

  it('com padrão da tela, o texto técnico não aparece; sem padrão, aparece', () => {
    const network = new TypeError('fetch failed');
    expect(apiErrorMessage(network, 'Não foi possível salvar.')).toBe('Não foi possível salvar.');
    expect(apiErrorMessage(network)).toBe('fetch failed');
    const server = fetchError(409, { message: 'Nome repetido' });
    expect(apiErrorMessage(server, 'Não foi possível salvar.')).toBe('Nome repetido');
  });

  it('o erro que chega depois de o servidor começar a responder também vira ApiError', async () => {
    const lateError = { statusCode: 429, message: 'Limite do Gemini atingido', isQuotaExceeded: true };
    const fetchMock = vi.fn().mockResolvedValue({ lateError });
    vi.stubGlobal('$fetch', fetchMock);
    const error = await apiRequest('/projects/1/wbs', { method: 'POST' }).catch((e) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 429, message: lateError.message, data: lateError });
    fetchMock.mockResolvedValue({ lateError: null });
    await expect(apiRequest('/tasks')).rejects.toMatchObject({ status: 500 });
  });

  it('reconhece o pedido cancelado', () => {
    expect(isAbortError(Object.assign(new Error('aborted'), { name: 'AbortError' }))).toBe(true);
    expect(isAbortError(fetchError(500, null))).toBe(false);
    expect(isAbortError(null)).toBe(false);
  });

  it('useApi devolve { data, error } e useApiFetch lança, os dois com o mesmo erro', async () => {
    vi.stubGlobal('$fetch', vi.fn().mockRejectedValue(fetchError(500, { message: 'caiu' })));
    const { data, error } = await useApi('/tasks').get();
    expect(data).toBeNull();
    expect(error).toBeInstanceOf(ApiError);
    await expect(useApiFetch().get('/tasks')).rejects.toBeInstanceOf(ApiError);
  });
});
