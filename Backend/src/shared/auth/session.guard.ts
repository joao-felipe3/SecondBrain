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
import { OUTSIDE_KEY } from './outside-key.decorator';
import type { OutsideKeyKind } from './outside-key.schema';
import type { OutsideAccess } from './outside-keys.service';
import { IS_PUBLIC_KEY } from './public.decorator';
import { SessionResolver } from './session-resolver';

export interface SessionRequest extends Request {
  /** Preenchido pelo guard quando a sessão é exigida. */
  sessionUserId?: string;
  /** Só nas rotas de fora: o que a chave permite. */
  outside?: OutsideAccess;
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
    // antes de olhar se a API pede sessão: sem a chave, a rota de fora não abre nem no computador
    const outside = this.markOf<OutsideKeyKind>(OUTSIDE_KEY, context);
    if (outside) return this.enterFromOutside(context, outside);
    if (!authRequired()) return true;
    if (context.getType() !== 'http') {
      // o gateway confere a sessão ao aceitar a conexão e guarda o usuário nela
      const client = context.switchToWs().getClient<{ data?: { sessionUserId?: string } }>();
      return Boolean(client?.data?.sessionUserId);
    }

    if (this.markOf<boolean>(IS_PUBLIC_KEY, context)) return true;

    const request = context.switchToHttp().getRequest<SessionRequest>();
    const userId =
      (await this.sessions.resolve(request)) ??
      (this.markOf<boolean>(GUARDIAN_DEVICE_KEY, context)
        ? await this.sessions.resolveDevice(request)
        : null);
    if (!userId) throw new UnauthorizedException('Entre para continuar.');
    if (namesAnotherUser(request, userId)) {
      throw new ForbiddenException('Este pedido é de outro usuário.');
    }
    request.sessionUserId = userId;
    return true;
  }

  private async enterFromOutside(context: ExecutionContext, kind: OutsideKeyKind): Promise<boolean> {
    const request = context.switchToHttp().getRequest<SessionRequest>();
    const outside = await this.sessions.resolveOutside(request, kind);
    if (!outside) throw new UnauthorizedException('Esta chave não vale. Crie outra nas Configurações.');
    request.outside = outside;
    request.sessionUserId = outside.userId;
    return true;
  }

  private markOf<T>(key: string, context: ExecutionContext): T | undefined {
    return this.reflector.getAllAndOverride<T>(key, [context.getHandler(), context.getClass()]);
  }
}
