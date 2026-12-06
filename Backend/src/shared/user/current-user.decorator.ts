import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { userIdOr } from './default-user';

/**
 * Quem está pedindo. Hoje lê o `userId` da query ou do corpo (como as rotas já aceitavam) e cai no usuário padrão;
 * quando o login chegar, passa a ler do token e as rotas não mudam.
 */
export function currentUserOf(request: Pick<Request, 'query' | 'body'>): string {
  const fromQuery = (request.query as Record<string, unknown> | undefined)?.userId;
  const fromBody = (request.body as Record<string, unknown> | undefined)?.userId;
  return userIdOr(typeof fromQuery === 'string' && fromQuery.trim() ? fromQuery : fromBody);
}

export const CurrentUser = createParamDecorator((_data: unknown, context: ExecutionContext) =>
  currentUserOf(context.switchToHttp().getRequest<Request>()),
);
