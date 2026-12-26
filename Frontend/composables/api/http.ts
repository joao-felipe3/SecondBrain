// Cliente HTTP único do Frontend (Fase 7, F-01): tudo passa por `$fetch` aqui. Antes havia o Axios (`useApi`) e o
// `$fetch` (`useApiFetch`), cada um com o próprio formato de erro.
import { clientIdHeaders } from '../live/clientId';
import { checkConnection, offline, serverAnswered } from '../offline/connection';
import { isKeptRead, loadRead, saveRead } from '../offline/readCache';
import { sessionLocked, waitForLogin } from './session';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface RequestOptions {
  method?: HttpMethod;
  body?: unknown;
  query?: Record<string, unknown>;
  headers?: Record<string, string>;
  signal?: AbortSignal;
  /** O pedido continua mesmo que a página feche. */
  keepalive?: boolean;
  /** Para arquivo (som, imagem); sem isto, a resposta é lida como JSON. */
  responseType?: 'arrayBuffer';
}

/**
 * O erro de toda chamada à API. `status` é 0 quando não houve resposta (rede, servidor fora, pedido cancelado).
 * `serverMessage` é o texto que o Backend mandou (o `message` do corpo), quando mandou; `message` é ele ou, sem ele,
 * o texto técnico do próprio erro.
 */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly data: unknown = null,
    readonly aborted = false,
    readonly serverMessage: string | null = null,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

const DEFAULT_API_BASE = 'http://localhost:3000';

/** A base da API (runtime config do Nuxt; nos testes, o padrão). */
export function apiBase(): string {
  try {
    const config = useRuntimeConfig();
    return String(config.public.apiBase || DEFAULT_API_BASE);
  } catch {
    return DEFAULT_API_BASE;
  }
}

/** Monta a URL completa a partir do caminho (`/tasks` ou `tasks`). */
export function apiUrl(path: string): string {
  return `${apiBase()}${path.startsWith('/') ? path : `/${path}`}`;
}

/** O Socket.IO lê o caminho como sala, não como endereço: vai só a origem, mesmo com a API em `/api`. */
export function socketUrl(namespace: string): string {
  return `${new URL(apiBase(), window.location.origin).origin}${namespace}`;
}

function bodyMessage(data: unknown): string | null {
  const message = (data as { message?: unknown } | null)?.message;
  if (typeof message === 'string' && message.trim()) return message;
  // o ValidationPipe do Nest manda a lista de problemas
  if (Array.isArray(message) && message.length) return message.map(String).join('; ');
  return null;
}

/** Converte qualquer falha de pedido no `ApiError`. Já sendo um, devolve igual. */
export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  const e = (error ?? {}) as {
    name?: string;
    message?: string;
    statusCode?: number;
    status?: number;
    data?: unknown;
    response?: { status?: number; _data?: unknown };
    cause?: { name?: string };
  };
  const aborted = e.name === 'AbortError' || e.cause?.name === 'AbortError';
  const status = Number(e.statusCode ?? e.status ?? e.response?.status ?? 0) || 0;
  const data = e.data ?? e.response?._data ?? null;
  const fromServer = bodyMessage(data);
  const message = fromServer ?? e.message ?? 'Falha ao falar com o servidor';
  return new ApiError(message, status, data, aborted, fromServer);
}

/**
 * O texto para mostrar ao usuário: o que o Backend mandou. Sem ele, o `fallback` quando a tela dá um (o texto técnico,
 * como "fetch failed", não aparece), ou o texto do próprio erro.
 */
export function apiErrorMessage(error: unknown, fallback?: string): string {
  const generic = fallback ?? 'Erro inesperado';
  if (!error) return generic;
  const parsed = toApiError(error);
  if (parsed.serverMessage) return parsed.serverMessage;
  return fallback ?? (parsed.message || generic);
}

/** O pedido foi cancelado (troca de tela, pedido repetido)? Não é erro para mostrar. */
export function isAbortError(error: unknown): boolean {
  return Boolean(error) && toApiError(error).aborted;
}

/**
 * O pedido não chegou ao Backend? É a falta de resposta, ou o 502/503/504 de quem fica na frente dele. Quando o próprio
 * Backend responde com um desses, o corpo traz `statusCode`.
 */
export function isUnreachable(error: unknown): boolean {
  const { status, data, aborted } = toApiError(error);
  if (status === 0) return !aborted;
  return [502, 503, 504].includes(status) && !(data as { statusCode?: unknown } | null)?.statusCode;
}

/** Quanto uma leitura espera antes de conferir se a conexão caiu (e, se caiu, mostrar a cópia guardada). */
const SLOW_READ_MS = 5000;

/** Uma leitura que fica guardada no aparelho: sem servidor, vale a última resposta. */
async function readOrKept<T>(path: string, ask: () => Promise<T>): Promise<T> {
  const answer = ask();
  void answer.then(
    (data) => saveRead(path, data),
    () => undefined,
  );
  let timer: ReturnType<typeof setTimeout> | undefined;
  // sinal fraco: o pedido pode ficar um minuto pendurado antes de falhar
  const keptWhenSlow = new Promise<T>((resolve) => {
    const giveUp = async () => {
      if (!offline.value) await checkConnection();
      const kept = offline.value ? await loadRead<T>(path) : undefined;
      if (kept !== undefined) resolve(kept);
    };
    timer = setTimeout(giveUp, offline.value ? SLOW_READ_MS / 5 : SLOW_READ_MS);
  });
  try {
    return await Promise.race([answer, keptWhenSlow]);
  } catch (error) {
    const kept = isUnreachable(error) ? await loadRead<T>(path) : undefined;
    if (kept === undefined) throw error;
    return kept;
  } finally {
    clearTimeout(timer);
  }
}

async function sendRequest<T = unknown>(path: string, options: RequestOptions): Promise<T> {
  const method = options.method ?? 'GET';
  const ask = () => callServer<T>(path, method, options);
  const isKept = typeof window !== 'undefined' && method === 'GET' && !options.query && isKeptRead(path);
  return isKept ? readOrKept(path, ask) : ask();
}

/** O Backend já tinha começado a responder quando o pedido falhou, então o erro veio no corpo de um 200. */
function throwLateError(data: unknown): void {
  if (typeof data !== 'object' || data === null || !('lateError' in data)) return;
  const late = data.lateError;
  const status = Number((late as { statusCode?: unknown } | null)?.statusCode) || 500;
  throw toApiError({ status, data: late });
}

async function callServer<T>(path: string, method: HttpMethod, options: RequestOptions): Promise<T> {
  try {
    const data = await $fetch<T>(apiUrl(path), {
      method,
      body: options.body as Record<string, unknown> | undefined,
      query: options.query,
      signal: options.signal,
      keepalive: options.keepalive,
      responseType: options.responseType as 'json' | undefined,
      // a sessão vai no cookie, e a API fica em outra porta ou endereço (ADR-025)
      credentials: 'include',
      // a gravação diz de qual aba veio: o aviso ao vivo volta com ela e esta aba não busca de novo
      headers: { ...clientIdHeaders(method), ...(options.headers ?? {}) },
    });
    throwLateError(data);
    serverAnswered();
    return data as T;
  } catch (error) {
    if (isUnreachable(error)) void checkConnection();
    else if (!toApiError(error).aborted) serverAnswered();
    throw toApiError(error);
  }
}

/** Leituras que esperam a senha. As telas que buscam de tempos em tempos repetiriam a mesma leitura a noite toda. */
const waitingReads = new Map<string, Promise<unknown>>();

async function requestWithSession<T>(path: string, options: RequestOptions): Promise<T> {
  // as rotas de entrada respondem 401 para senha errada: quem trata é a tela
  const ownsLogin = import.meta.server || /^\/?auth\//.test(path);
  if (ownsLogin) return sendRequest<T>(path, options);
  for (;;) {
    try {
      if (sessionLocked.value) await waitForLogin(options.signal);
      return await sendRequest<T>(path, options);
    } catch (error) {
      const failure = toApiError(error);
      if (failure.status !== 401) throw failure;
      await waitForLogin(options.signal).catch((cancelled) => {
        throw toApiError(cancelled);
      });
    }
  }
}

type Gate = (path: string, method: HttpMethod) => Promise<unknown> | undefined;
let gate: Gate | null = null;

/** Quem precisa agir antes de um pedido sair (a conclusão que ainda esperava o "Desfazer"). */
export function beforeRequest(next: Gate): void {
  gate = next;
}

/**
 * Faz o pedido. Lança `ApiError` em qualquer falha, menos na falta de sessão: aí o pedido espera a pessoa entrar e é
 * refeito.
 */
export async function apiRequest<T = unknown>(path: string, options: RequestOptions = {}): Promise<T> {
  const pending = gate?.(path, options.method ?? 'GET');
  if (pending) await pending;
  const repeatable = sessionLocked.value && (options.method ?? 'GET') === 'GET' && !options.signal;
  if (!repeatable) return requestWithSession<T>(path, options);
  const key = `${path}?${JSON.stringify(options.query ?? {})}`;
  const waiting = waitingReads.get(key) as Promise<T> | undefined;
  if (waiting) return waiting;
  const request = requestWithSession<T>(path, options).finally(() => waitingReads.delete(key));
  waitingReads.set(key, request);
  return request;
}
