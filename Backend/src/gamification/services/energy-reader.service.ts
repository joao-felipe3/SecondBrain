import { Injectable } from '@nestjs/common';
import { localDayKey, normalizeTzOffset } from '../rules/game-days.util';
import type { VitalCause, VitalSource } from '../rules/vitals';
import type { CharacterState } from '../schemas/character-state.schema';
import { GameLedgerService } from './game-ledger.service';
import { VitalLogService } from './vital-log.service';

export type EnergySource = Extract<VitalSource, 'manual' | 'health'>;

export interface EnergyReading {
  level: number;
  source: EnergySource;
  updatedAt: string | null;
  fallback: boolean;
  /** Quanto as missões de hoje já gastaram; `level` já vem descontado. */
  spent: number;
}

/** O gasto vale só no dia dele: depois da noite, a Energia volta à última leitura (Fase 14, item 11). */
interface StoredSpending {
  day: string;
  amount: number;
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

  async read(userId: string, now: Date = new Date(), known?: CharacterState): Promise<EnergyReading> {
    const state = known ?? (await this.ledger.getState(userId));
    const spending = state.extra?.energySpent as StoredSpending | null | undefined;
    const today = localDayKey(now, normalizeTzOffset(state.tzOffsetMinutes));
    const spent = spending?.day === today ? spending.amount : 0;
    const stored = state.extra?.energy as Partial<EnergyReading> | undefined;
    const n = Number(stored?.level);
    if (stored && Number.isFinite(n)) {
      return {
        level: Math.min(100, Math.max(0, Math.round(n) - spent)),
        source: stored.source === 'health' ? 'health' : 'manual',
        updatedAt: typeof stored.updatedAt === 'string' ? stored.updatedAt : null,
        fallback: false,
        spent,
      };
    }
    return {
      level: Math.max(0, NEUTRAL_ENERGY_FALLBACK - spent),
      source: 'manual',
      updatedAt: null,
      fallback: true,
      spent,
    };
  }

  async recordManual(userId: string, level: number, now: Date = new Date()): Promise<EnergyReading> {
    const before = await this.read(userId, now);
    const clamped = Math.min(100, Math.max(0, Math.round(Number(level))));
    const energy = {
      level: clamped,
      source: 'manual',
      updatedAt: now.toISOString(),
      fallback: false,
    } as const;
    // a leitura nova já conta com o que foi gasto até aqui
    await this.ledger.setExtra(userId, { energy, energySpent: null });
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
    return { ...energy, spent: 0 };
  }

  /** Gasta Energia hoje (negativo devolve). Quem chama garante uma vez por causa. Devolve quanto a barra mudou. */
  async spend(
    userId: string,
    amount: number,
    cause: Extract<VitalCause, 'effort' | 'rpe' | 'recovery'>,
    now: Date = new Date(),
  ): Promise<number> {
    const before = await this.read(userId, now);
    const day = localDayKey(
      now,
      normalizeTzOffset((await this.ledger.getState(userId)).tzOffsetMinutes),
    );
    const energySpent: StoredSpending = { day, amount: Math.max(0, before.spent + amount) };
    await this.ledger.setExtra(userId, { energySpent });
    const { level } = await this.read(userId, now);
    const delta = level - before.level;
    if (!delta) return 0;
    const change = {
      userId,
      vital: 'energy',
      delta,
      value: level,
      source: cause === 'effort' ? 'app' : 'manual',
      cause,
      occurredAt: now,
    } as const;
    await this.vitals.record(change);
    this.vitals.announce(change);
    return delta;
  }
}
