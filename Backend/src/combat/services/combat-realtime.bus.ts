import { Injectable } from '@nestjs/common';
import type { Namespace } from 'socket.io';

export const combatRoomForUser = (userId: string): string => `user:${userId}`;

/**
 * Barramento fino entre os serviços de combate e o `CombatGateway` (Socket.io),
 * evitando dependências circulares e facilitando testes unitários.
 */
@Injectable()
export class CombatRealtimeBus {
  private server: Namespace | null = null;

  bindServer(server: Namespace): void {
    this.server = server;
  }

  private emit(userId: string, event: string, payload: Record<string, unknown>): void {
    if (!this.server) return;
    this.server.to(combatRoomForUser(userId)).emit(event, payload);
  }

  emitState(userId: string, payload: Record<string, unknown>): void {
    this.emit(userId, 'combat:state', payload);
  }

  emitDamage(userId: string, payload: Record<string, unknown>): void {
    this.emit(userId, 'combat:damage', payload);
  }

  emitCriticalStrike(userId: string, payload: Record<string, unknown>): void {
    this.emit(userId, 'combat:critical_strike', payload);
  }

  emitInterrupted(userId: string, payload: Record<string, unknown>): void {
    this.emit(userId, 'combat:interrupted', payload);
  }
}
