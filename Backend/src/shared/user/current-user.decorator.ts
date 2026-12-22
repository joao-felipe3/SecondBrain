import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { userIdOr } from './default-user';

/**
 * Quem está pedindo. Com sessão (ADR-025), é o usuário dela. Sem sessão, lê o `userId` da query ou do corpo (como as
 * rotas já aceitavam) e cai no usuário padrão. Rota nova usa isto e nunca recebe `:userId`.
 */
export function currentUserOf(
  request: Pick<Request, 'query' | 'body'> & { sessionUserId?: string },
): string {
  if (request.sessionUserId) return request.sessionUserId;
  const fromQuery = (request.query as Record<string, unknown> | undefined)?.userId;
  const fromBody = (request.body as Record<string, unknown> | undefined)?.userId;
  return userIdOr(typeof fromQuery === 'string' && fromQuery.trim() ? fromQuery : fromBody);
}

export const CurrentUser = createParamDecorator((_data: unknown, context: ExecutionContext) =>
  currentUserOf(context.switchToHttp().getRequest<Request>()),
);
