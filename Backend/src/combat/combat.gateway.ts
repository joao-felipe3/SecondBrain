import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import { corsOptions } from '../common/config/cors.config';
import { authRequired } from '../shared/auth/auth-required';
import { DEFAULT_USER_ID } from '../shared/user/default-user';
import { CombatRealtimeBus, combatRoomForUser } from './services/combat-realtime.bus';
import { CombatService } from './services/combat.service';

@WebSocketGateway({
  namespace: '/combat',
  cors: { origin: corsOptions.origin, credentials: true },
})
export class CombatGateway implements OnGatewayInit, OnGatewayConnection {
  @WebSocketServer()
  server!: Server;

  constructor(
    private readonly combat: CombatService,
    private readonly realtime: CombatRealtimeBus,
  ) {}

  afterInit(server: Server): void {
    this.realtime.bindServer(server);
  }

  async handleConnection(client: Socket): Promise<void> {
    // o guard não cobre a conexão: até o login conferir a sessão aqui, exigir sessão fecha o socket (ADR-025)
    if (authRequired()) {
      client.disconnect(true);
      return;
    }
    const rawUser = client.handshake?.query?.userId;
    const userId = typeof rawUser === 'string' && rawUser.trim() ? rawUser.trim() : DEFAULT_USER_ID;
    await client.join(combatRoomForUser(userId));
    const snapshot = await this.combat.getState(userId);
    client.emit('combat:state', snapshot);
  }

  @SubscribeMessage('combat:sync')
  async onSync(@MessageBody() body: { userId?: string } = {}): Promise<Record<string, unknown>> {
    const userId = body?.userId || DEFAULT_USER_ID;
    const snapshot = await this.combat.getState(userId);
    return snapshot as unknown as Record<string, unknown>;
  }

  @SubscribeMessage('combo-breaker')
  async onComboBreaker(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { userId?: string; reason?: string } = {},
  ): Promise<Record<string, unknown>> {
    const rawUser = client?.handshake?.query?.userId;
    const fallbackUser =
      typeof rawUser === 'string' && rawUser.trim() ? rawUser.trim() : DEFAULT_USER_ID;
    const userId = body?.userId || fallbackUser;
    const snapshot = await this.combat.interruptCombat(userId, body?.reason || 'combo-breaker');
    return snapshot as unknown as Record<string, unknown>;
  }
}
