import { Controller, MessageEvent, Req, Sse } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { filter, interval, map, merge, of, switchMap, takeWhile, type Observable } from 'rxjs';
import { authRequired } from '../auth/auth-required';
import { SessionResolver } from '../auth/session-resolver';
import { CurrentUser } from '../user/current-user.decorator';
import { LiveUpdatesService } from './live-updates.service';

/** Batimento para proxies e navegador não fecharem o fluxo parado. */
export const HEARTBEAT_MS = 25_000;

@ApiTags('events')
@Controller('events')
export class LiveUpdatesController {
  constructor(
    private readonly live: LiveUpdatesService,
    private readonly sessions: SessionResolver,
  ) {}

  /**
   * Fluxo SSE do usuário (`?userId=`, ou o usuário padrão). Primeiro `ready` (depois de reconectar, o Frontend
   * busca tudo de novo, porque pode ter perdido avisos), depois `view.updated` a cada mudança e `heartbeat` a cada
   * 25 s. Quando o cliente fecha, o Nest cancela a assinatura. O batimento também confere a sessão: vencida ou com a
   * senha trocada, o fluxo termina.
   */
  @Sse('stream')
  @ApiOperation({ summary: 'Avisos ao vivo: qual visão mudou (SSE)' })
  stream(@CurrentUser() userId: string, @Req() request: Request): Observable<MessageEvent> {
    const updates = this.live.updates.pipe(
      filter((message) => !message.userId || message.userId === userId),
      map((message) => ({ data: message })),
    );
    const heartbeat = interval(HEARTBEAT_MS).pipe(
      switchMap(() => this.sessionStands(request)),
      map((alive) => ({ data: { type: alive ? 'heartbeat' : 'session-ended' } })),
    );
    return merge(of({ data: { type: 'ready' } }), updates, heartbeat).pipe(
      takeWhile((message) => message.data.type !== 'session-ended'),
    );
  }

  private async sessionStands(request: Request): Promise<boolean> {
    if (!authRequired()) return true;
    // banco fora do ar não é sessão encerrada
    return this.sessions.resolve(request).then(
      (userId) => userId !== null,
      () => true,
    );
  }
}
