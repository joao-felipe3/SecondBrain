import { OnModuleDestroy } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type { Namespace, Socket } from 'socket.io';
import { corsOptions } from '../common/config/cors.config';
import { authRequired } from '../shared/auth/auth-required';
import { SessionResolver } from '../shared/auth/session-resolver';
import { userIdOr } from '../shared/user/default-user';
import { CombatRealtimeBus, combatRoomForUser } from './services/combat-realtime.bus';
import { CombatService } from './services/combat.service';

/** O Frontend reconhece este texto e pede a senha (`useCombatSocket.ts`). */
export const SOCKET_UNAUTHORIZED = 'unauthorized';

/** De quanto em quanto tempo as conexões abertas têm a sessão conferida de novo. */
export const SESSION_RECHECK_MS = 60_000;

interface SocketData {
  sessionUserId?: string;
}

/** Com sessão, o usuário é o dela e o que o cliente disser não conta. Sem exigência, vale o que ele mandar. */
function userOf(client: Socket, claimed?: string): string {
  const { sessionUserId } = (client.data ?? {}) as SocketData;
  return sessionUserId ?? userIdOr(claimed || client.handshake?.query?.userId);
}

@WebSocketGateway({
  namespace: '/combat',
  cors: { origin: corsOptions.origin, credentials: true },
})
export class CombatGateway implements OnGatewayInit, OnGatewayConnection, OnModuleDestroy {
  @WebSocketServer()
  server!: Namespace;

  private recheck: ReturnType<typeof setInterval> | null = null;

  constructor(
    private readonly combat: CombatService,
    private readonly realtime: CombatRealtimeBus,
    private readonly sessions: SessionResolver,
  ) {}

  afterInit(server: Namespace): void {
    this.realtime.bindServer(server);
    // antes da conexão: nenhuma mensagem chega de quem ainda não foi conferido
    server.use((client, next) => {
      this.admit(client).then(
        (allowed) => next(allowed ? undefined : new Error(SOCKET_UNAUTHORIZED)),
        () => next(new Error('session-check-failed')),
      );
    });
    this.recheck = setInterval(() => void this.dropEndedSessions(), SESSION_RECHECK_MS);
    this.recheck.unref();
  }

  onModuleDestroy(): void {
    if (this.recheck) clearInterval(this.recheck);
  }

  private async admit(client: Socket): Promise<boolean> {
    if (!authRequired()) return true;
    const userId = await this.sessions.resolve(client.handshake);
    if (!userId) return false;
    (client.data as SocketData).sessionUserId = userId;
    return true;
  }

  /** Sessão vencida ou senha trocada: a conexão já aberta também cai. */
  async dropEndedSessions(): Promise<void> {
    if (!authRequired()) return;
    for (const client of this.server.sockets.values()) {
      // banco fora do ar não é sessão encerrada: na dúvida, confere de novo no próximo minuto
      const allowed = await this.admit(client).catch(() => true);
      if (!allowed) client.disconnect(true);
    }
  }

  async handleConnection(client: Socket): Promise<void> {
    const userId = userOf(client);
    await client.join(combatRoomForUser(userId));
    const snapshot = await this.combat.getState(userId);
    client.emit('combat:state', snapshot);
  }

  @SubscribeMessage('combat:sync')
  async onSync(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { userId?: string } = {},
  ): Promise<Record<string, unknown>> {
    const snapshot = await this.combat.getState(userOf(client, body?.userId));
    return snapshot as unknown as Record<string, unknown>;
  }

  @SubscribeMessage('combo-breaker')
  async onComboBreaker(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { userId?: string; reason?: string } = {},
  ): Promise<Record<string, unknown>> {
    const userId = userOf(client, body?.userId);
    const snapshot = await this.combat.interruptCombat(userId, body?.reason || 'combo-breaker');
    return snapshot as unknown as Record<string, unknown>;
  }
}
