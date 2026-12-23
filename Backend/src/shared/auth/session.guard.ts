import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { authRequired } from './auth-required';
import { GUARDIAN_DEVICE_KEY } from './guardian-device.decorator';
import { IS_PUBLIC_KEY } from './public.decorator';
import { SessionResolver } from './session-resolver';

export interface SessionRequest extends Request {
  /** Preenchido pelo guard quando a sessão é exigida. */
  sessionUserId?: string;
}

/** O pedido cita outro usuário no endereço, na query ou no corpo? */
function namesAnotherUser(request: Request, sessionUserId: string): boolean {
  const sources: unknown[] = [request.params, request.query, request.body];
  return sources.some((source) => {
    const userId = (source as Record<string, unknown> | null | undefined)?.userId;
    return userId !== undefined && userId !== null && userId !== '' && userId !== sessionUserId;
  });
}

/**
 * Vale para toda rota (ADR-025). As rotas antigas ainda recebem `userId` do cliente; em vez de reescrever cada uma,
 * o guard recusa o pedido quando esse id não é o da sessão.
 */
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: SessionResolver,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (!authRequired()) return true;
    if (context.getType() !== 'http') {
      // o gateway confere a sessão ao aceitar a conexão e guarda o usuário nela
      const client = context.switchToWs().getClient<{ data?: { sessionUserId?: string } }>();
      return Boolean(client?.data?.sessionUserId);
    }

    const marked = (key: string) =>
      this.reflector.getAllAndOverride<boolean>(key, [context.getHandler(), context.getClass()]);
    if (marked(IS_PUBLIC_KEY)) return true;

    const request = context.switchToHttp().getRequest<SessionRequest>();
    const userId =
      (await this.sessions.resolve(request)) ??
      (marked(GUARDIAN_DEVICE_KEY) ? await this.sessions.resolveDevice(request) : null);
    if (!userId) throw new UnauthorizedException('Entre para continuar.');
    if (namesAnotherUser(request, userId)) {
      throw new ForbiddenException('Este pedido é de outro usuário.');
    }
    request.sessionUserId = userId;
    return true;
  }
}
