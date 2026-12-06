import { Controller, MessageEvent, Sse } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { filter, interval, map, merge, of, type Observable } from 'rxjs';
import { CurrentUser } from '../user/current-user.decorator';
import { LiveUpdatesService } from './live-updates.service';

/** Batimento para proxies e navegador não fecharem o fluxo parado. */
export const HEARTBEAT_MS = 25_000;

@ApiTags('events')
@Controller('events')
export class LiveUpdatesController {
  constructor(private readonly live: LiveUpdatesService) {}

  /**
   * Fluxo SSE do usuário (`?userId=`, ou o usuário padrão). Primeiro `ready` (depois de reconectar, o Frontend
   * busca tudo de novo, porque pode ter perdido avisos), depois `view.updated` a cada mudança e `heartbeat` a cada
   * 25 s. Quando o cliente fecha, o Nest cancela a assinatura.
   */
  @Sse('stream')
  @ApiOperation({ summary: 'Avisos ao vivo: qual visão mudou (SSE)' })
  stream(@CurrentUser() userId: string): Observable<MessageEvent> {
    const updates = this.live.updates.pipe(
      filter((message) => !message.userId || message.userId === userId),
      map((message) => ({ data: message })),
    );
    const heartbeat = interval(HEARTBEAT_MS).pipe(map(() => ({ data: { type: 'heartbeat' } })));
    return merge(of({ data: { type: 'ready' } }), updates, heartbeat);
  }
}
