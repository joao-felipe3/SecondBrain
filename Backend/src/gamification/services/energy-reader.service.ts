import { Injectable } from '@nestjs/common';
import type { VitalSource } from '../rules/vitals';
import { GameLedgerService } from './game-ledger.service';
import { VitalLogService } from './vital-log.service';

export type EnergySource = Extract<VitalSource, 'manual' | 'health'>;

export interface EnergyReading {
  level: number;
  source: EnergySource;
  updatedAt: string | null;
  fallback: boolean;
}

/** Valor neutro usado quando ainda não há leitura manual ou biométrica (item 20). */
export const NEUTRAL_ENERGY_FALLBACK = 60;

/**
 * Porta read-only de Energia (Fase 10, itens 18 e 20).
 * Hoje lê o nível discreto manual (0–100, sem peso nem biometria bruta) com fallback neutro 60;
 * na Fase 14 passa a aceitar também `source: 'health'` pela mesma interface.
 */
@Injectable()
export class EnergyReaderService {
  constructor(
    private readonly ledger: GameLedgerService,
    private readonly vitals: VitalLogService,
  ) {}

  async read(userId: string): Promise<EnergyReading> {
    const state = await this.ledger.getState(userId);
    const stored = state.extra?.energy as Partial<EnergyReading> | undefined;
    const n = Number(stored?.level);
    if (stored && Number.isFinite(n)) {
      return {
        level: Math.min(100, Math.max(0, Math.round(n))),
        source: stored.source === 'health' ? 'health' : 'manual',
        updatedAt: typeof stored.updatedAt === 'string' ? stored.updatedAt : null,
        fallback: false,
      };
    }
    return {
      level: NEUTRAL_ENERGY_FALLBACK,
      source: 'manual',
      updatedAt: null,
      fallback: true,
    };
  }

  async recordManual(userId: string, level: number, now: Date = new Date()): Promise<EnergyReading> {
    const before = await this.read(userId);
    const clamped = Math.min(100, Math.max(0, Math.round(Number(level))));
    const reading: EnergyReading = {
      level: clamped,
      source: 'manual',
      updatedAt: now.toISOString(),
      fallback: false,
    };
    await this.ledger.setExtra(userId, { energy: reading });
    const change = {
      userId,
      vital: 'energy',
      delta: clamped - before.level,
      value: clamped,
      source: 'manual',
      cause: 'checkin',
      occurredAt: now,
    } as const;
    await this.vitals.record(change);
    this.vitals.announce(change);
    return reading;
  }
}
