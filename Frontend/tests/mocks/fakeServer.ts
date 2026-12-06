import { vi } from 'vitest';

/**
 * Servidor falso para os testes de componente: troca o `$fetch` global (por onde passa o cliente único,
 * `composables/api/http.ts`) por `api.get(caminho)` / `api.post(caminho, corpo)`. As respostas seguem o envelope
 * `{ data: corpo }` (o teste diz o corpo que o servidor devolveria). Para simular erro do servidor, rejeite com
 * `{ statusCode, data: { message } }`, o formato do erro do `$fetch`.
 */
export function stubFakeServer() {
  const api = { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() };
  vi.stubGlobal('$fetch', async (url: string, options: { method?: string; body?: unknown } = {}) => {
    const path = String(url).replace(/^https?:\/\/[^/]+/, '');
    const method = (options.method ?? 'GET').toLowerCase() as keyof typeof api;
    const reply =
      method === 'get' || method === 'delete'
        ? await api[method](path)
        : await api[method](path, options.body);
    return (reply as { data?: unknown } | undefined)?.data;
  });
  return api;
}
