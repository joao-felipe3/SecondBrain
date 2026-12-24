import { BadRequestException, Injectable } from '@nestjs/common';
import type { GameSettings } from '../game-settings.types';
import { gameStatus } from '../rules/character-snapshot.util';
import {
  DAY_ENERGY_TUNING,
  capacityFactor,
  checkinEnergy,
  dayMode,
  recentAverage,
  type DayChoice,
  type DayMode,
  type Disposition,
  type MorningEnergy,
  type StoredDayEnergy,
} from '../rules/day-energy.util';
import { DURABILITY_TUNING, type SleepAnswer } from '../rules/durability-rules.util';
import { localDayKey, normalizeTzOffset } from '../rules/game-days.util';
import { DurabilityService } from './durability.service';
import { EnergyReaderService } from './energy-reader.service';
import type { CharacterState } from '../schemas/character-state.schema';
import { GameLedgerService } from './game-ledger.service';

export interface DayEnergyView {
  day: string;
  /** Já há leitura da manhã (check-in ou atalho)? */
  checkedIn: boolean;
  source: StoredDayEnergy['source'] | null;
  /** A resposta do sono de hoje, venha do check-in ou do toque da Durabilidade. */
  sleep: SleepAnswer | null;
  disposition: Disposition | null;
  level: number | null;
  durabilityBonus: number;
  /** Média das manhãs recentes; `null` enquanto calibra. */
  average: number | null;
  mode: DayMode;
  choice: DayChoice | null;
  /** Multiplicador da capacidade que vale agora. */
  factor: number;
  /** O bônus de XP do sono bom está valendo? */
  rested: boolean;
}

/** Energia do dia (Fase 14): a leitura da manhã, a média recente e o modo que ajusta a capacidade do plano. */
@Injectable()
export class DayEnergyService {
  constructor(
    private readonly ledger: GameLedgerService,
    private readonly durability: DurabilityService,
    private readonly energy: EnergyReaderService,
  ) {}

  async view(
    userId: string,
    settings: GameSettings,
    now: Date = new Date(),
    known?: CharacterState,
  ): Promise<DayEnergyView> {
    const { today, stored, history } = await this.load(userId, now, known);
    const sleep = await this.durability.sleepOn(userId, today);
    const active = gameStatus(settings) === 'active';
    const average = recentAverage(history, today);
    const mode = stored && active ? dayMode(stored.level, average, settings) : 'normal';
    return {
      day: today,
      checkedIn: stored !== null,
      source: stored?.source ?? null,
      sleep,
      disposition: stored?.disposition ?? null,
      level: stored?.level ?? null,
      durabilityBonus: stored?.durabilityBonus ?? 0,
      average,
      mode,
      choice: stored?.choice ?? null,
      factor: capacityFactor(mode, stored?.choice ?? null),
      rested: active && settings.restedXpEnabled !== false && sleep === 'good',
    };
  }

  /** Multiplicador da capacidade num dia do plano: só o dia da leitura muda, os outros valem 1. */
  async factorFor(
    userId: string,
    date: string,
    settings: GameSettings,
    now: Date = new Date(),
  ): Promise<number> {
    const view = await this.view(userId, settings, now);
    return view.day === date ? view.factor : 1;
  }

  /** Check-in da manhã; devolve a Energia. Repetir no mesmo dia corrige a resposta e zera a escolha do modo. */
  async checkIn(
    userId: string,
    input: { sleep?: SleepAnswer; disposition: Disposition },
    settings: GameSettings,
    now: Date = new Date(),
  ): Promise<number> {
    const { today, previous, history } = await this.load(userId, now);
    const sleep = input.sleep ?? (await this.durability.sleepOn(userId, today));
    if (!sleep) throw new BadRequestException('Conte também como foi o sono.');
    if (input.sleep) {
      const value = DURABILITY_TUNING.sleep[input.sleep];
      await this.durability.recordSignal(userId, 'sleep', value, 'manual', today, now);
    }
    const boosted = settings.durabilityEnabled === true && settings.vitalInteractionsEnabled !== false;
    const durability = boosted ? (await this.durability.state(userId, settings, now)).value : null;
    const { level, durabilityBonus } = checkinEnergy(sleep, input.disposition, durability);
    await this.save(userId, previous, history, {
      day: today,
      level,
      source: 'checkin',
      sleep,
      disposition: input.disposition,
      durabilityBonus,
      choice: null,
    });
    await this.energy.recordManual(userId, level, now);
    await this.countCheckIn(userId, today, now);
    return level;
  }

  /** Põe a resposta no histórico, uma por dia: é o que as missões e a conquista de check-in contam. */
  private async countCheckIn(userId: string, day: string, at: Date): Promise<void> {
    await this.ledger.record({
      userId,
      kind: 'check-in',
      deltas: {},
      idempotencyKey: `check-in:morning:${userId}:${day}`,
      dayKey: day,
      occurredAt: at,
      source: { event: 'character.energy_reported' },
      explanation: ['Check-in da manhã'],
      meta: { morning: true },
    });
  }

  /**
   * Check-in respondido sem internet, que só chegou agora. No mesmo dia vale como o normal, sem passar por cima de uma
   * resposta já dada. De um dia que passou fica só o sono: a Energia daquela manhã não serve para hoje, e o retorno é
   * `null`.
   */
  async lateCheckIn(
    userId: string,
    input: { sleep?: SleepAnswer; disposition: Disposition },
    settings: GameSettings,
    answered: Date,
    now: Date = new Date(),
  ): Promise<number | null> {
    const { today, stored, tz } = await this.load(userId, now);
    const day = localDayKey(answered, tz);
    if (day === today) {
      return stored?.source === 'checkin' ? null : this.checkIn(userId, input, settings, now);
    }
    if (!input.sleep || (await this.durability.sleepOn(userId, day))) return null;
    const value = DURABILITY_TUNING.sleep[input.sleep];
    await this.durability.recordSignal(userId, 'sleep', value, 'manual', day, now);
    await this.countCheckIn(userId, day, answered);
    return null;
  }

  /** O atalho 0 a 100: se for a primeira leitura do dia, ela também define o orçamento. */
  async fromSlider(userId: string, level: number, now: Date = new Date()): Promise<void> {
    const { today, stored, previous, history } = await this.load(userId, now);
    if (stored) return;
    await this.save(userId, previous, history, {
      day: today,
      level: Math.round(level),
      source: 'slider',
      sleep: null,
      disposition: null,
      durabilityBonus: 0,
      choice: null,
    });
  }

  /** Aceita o Berserk, recusa a oferta ou dispensa o Survival, só por hoje. */
  async choose(
    userId: string,
    choice: DayChoice,
    settings: GameSettings,
    now: Date = new Date(),
  ): Promise<void> {
    const { mode } = await this.view(userId, settings, now);
    if (mode === 'normal') throw new BadRequestException('Hoje é um dia normal: não há o que escolher.');
    if (mode === 'survival' && choice === 'accept') {
      throw new BadRequestException('O Survival já vale sozinho; só dá para dispensar.');
    }
    const { stored } = await this.load(userId, now);
    await this.ledger.setExtra(userId, { dayEnergy: { ...stored, choice } });
  }

  private async load(userId: string, now: Date, known?: CharacterState) {
    const state = known ?? (await this.ledger.getState(userId));
    const tz = normalizeTzOffset(state.tzOffsetMinutes);
    const today = localDayKey(now, tz);
    const last = (state.extra?.dayEnergy as StoredDayEnergy | undefined) ?? null;
    const saved = Array.isArray(state.extra?.dayEnergyHistory)
      ? (state.extra.dayEnergyHistory as MorningEnergy[])
      : [];
    const previous = last && last.day !== today ? last : null;
    return {
      tz,
      today,
      stored: last?.day === today ? last : null,
      previous,
      history: previous ? [...saved, { day: previous.day, level: previous.level }] : saved,
    };
  }

  /** Grava o dia; se havia uma leitura de outro dia, ela passa para o histórico. */
  private async save(
    userId: string,
    previous: StoredDayEnergy | null,
    history: MorningEnergy[],
    dayEnergy: StoredDayEnergy,
  ): Promise<void> {
    await this.ledger.setExtra(userId, {
      dayEnergy,
      ...(previous ? { dayEnergyHistory: history.slice(-DAY_ENERGY_TUNING.historySize) } : {}),
    });
  }
}
