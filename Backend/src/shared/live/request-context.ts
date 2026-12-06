import { AsyncLocalStorage } from 'node:async_hooks';
import type { NextFunction, Request, Response } from 'express';

/** Cabeçalho com que cada aba do Frontend se identifica nas gravações. */
export const CLIENT_ID_HEADER = 'x-client-id';

export interface RequestContext {
  /** A aba que fez o pedido: o aviso de mudança volta com ela, e a própria aba não busca de novo. */
  clientId?: string;
}

const storage = new AsyncLocalStorage<RequestContext>();

/** O contexto do pedido em andamento (vazio fora de um pedido: script, ouvinte agendado, teste). */
export function currentRequestContext(): RequestContext {
  return storage.getStore() ?? {};
}

/** Roda `fn` com este contexto (os testes usam para simular um pedido). */
export function runWithRequestContext<T>(context: RequestContext, fn: () => T): T {
  return storage.run(context, fn);
}

/** Middleware do Express: guarda a aba que pediu durante todo o pedido. */
export function requestContextMiddleware(req: Request, _res: Response, next: NextFunction): void {
  const raw = req.headers[CLIENT_ID_HEADER];
  const clientId = (Array.isArray(raw) ? raw[0] : raw)?.trim().slice(0, 64) || undefined;
  storage.run({ clientId }, next);
}
