import { Injectable, Logger, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { envNumber } from '../../../config/env';
import { AiBudgetError } from '../../../shared/errors';
import { AiBudgetReachedEvent, DomainEventBus, DomainEvents } from '../../../shared/events';
import { DEFAULT_USER_ID } from '../../../shared/user/default-user';
import { type AiUsage, costOf } from './ai-pricing';
import { AiSpendDay, type AiSpendDayDocument } from './ai-spend-day.schema';

export const DEFAULT_DAILY_BUDGET_USD = 1;

/** Uma chamada autorizada. Quem chamou diz depois quanto ela gastou de verdade, ou que não gastou. */
export interface AiCharge {
  settle(actual: AiUsage): Promise<void>;
  release(): void;
}

const FREE: AiCharge = { settle: () => Promise.resolve(), release: () => undefined };

/** `0` desliga a IA paga. Valor inválido cai no padrão, para um erro de digitação não tirar o teto. */
export function dailyBudgetUsd(): number {
  const value = envNumber('AI_DAILY_BUDGET_USD');
  return value !== undefined && value >= 0 ? value : DEFAULT_DAILY_BUDGET_USD;
}

/**
 * Teto diário de gasto com IA (Fase 17), somando todos os modelos. Cada chamada paga reserva antes o pior caso, para
 * várias ao mesmo tempo não passarem juntas do teto. Modelo grátis não passa por aqui e continua respondendo.
 */
@Injectable()
export class AiBudgetService {
  private readonly logger = new Logger('AiBudget');
  private reserved = 0;

  constructor(
    @InjectModel(AiSpendDay.name) private readonly days: Model<AiSpendDayDocument>,
    @Optional() private readonly bus?: DomainEventBus,
  ) {}

  private today(): string {
    return new Date().toISOString().slice(0, 10);
  }

  /** Cabe no teto? Se não couber, avisa a pessoa uma vez por dia. */
  async allows(estimate: AiUsage): Promise<boolean> {
    const cost = costOf(estimate);
    if (cost === 0) return true;
    const day = await this.days.findOne({ day: this.today() }).lean();
    if ((day?.usd ?? 0) + this.reserved + cost <= dailyBudgetUsd()) return true;
    await this.announce();
    return false;
  }

  /** Quanto ainda dá para gastar hoje, sem avisar ninguém. */
  async remainingUsd(): Promise<number> {
    const day = await this.days.findOne({ day: this.today() }).lean();
    return Math.max(0, dailyBudgetUsd() - (day?.usd ?? 0) - this.reserved);
  }

  /** Acerta, no dia em que foi anotado, um gasto que só se conheceu no fim. */
  async correct(when: Date, deltaUsd: number): Promise<void> {
    try {
      await this.days.updateOne({ day: when.toISOString().slice(0, 10) }, { $inc: { usd: deltaUsd } });
    } catch (error) {
      this.logger.warn(`Gasto da IA não acertado: ${error instanceof Error ? error.message : ''}`);
    }
  }

  /** Reserva o pior caso da chamada, ou lança `AiBudgetError`. Sem banco para conferir, a chamada paga não sai. */
  async reserve(estimate: AiUsage): Promise<AiCharge> {
    const cost = costOf(estimate);
    if (cost === 0) return FREE;
    // entra na conta antes da leitura do banco: outra chamada no meio do caminho já a enxerga
    this.reserved += cost;
    let open = true;
    let settled = false;
    const release = () => {
      if (open) this.reserved = Math.max(0, this.reserved - cost);
      open = false;
    };
    try {
      const day = await this.days.findOne({ day: this.today() }).lean();
      if ((day?.usd ?? 0) + this.reserved > dailyBudgetUsd()) {
        await this.announce();
        throw new AiBudgetError(dailyBudgetUsd());
      }
    } catch (error) {
      release();
      throw error;
    }
    return {
      release,
      settle: async (actual) => {
        if (settled) return;
        settled = true;
        try {
          await this.days.updateOne(
            { day: this.today() },
            { $inc: { usd: costOf(actual), calls: 1 } },
            { upsert: true },
          );
          release();
        } catch (error) {
          // a resposta já foi paga e vale; a reserva fica presa para o gasto não sumir da conta
          this.logger.warn(`Gasto da IA não gravado: ${error instanceof Error ? error.message : ''}`);
        }
      },
    };
  }

  private async announce(): Promise<void> {
    const limit = dailyBudgetUsd();
    // com 0 a pessoa desligou a IA paga de propósito
    if (limit === 0) return;
    const day = this.today();
    await this.days.updateOne({ day }, { $setOnInsert: { usd: 0, calls: 0 } }, { upsert: true });
    const first = await this.days.updateOne(
      { day, announced: { $ne: true } },
      { $set: { announced: true } },
    );
    if (first.modifiedCount === 0) return;
    this.logger.warn(`Teto diário de US$ ${limit.toFixed(2)} com IA atingido`);
    this.bus?.publish(DomainEvents.AiBudgetReached, new AiBudgetReachedEvent(DEFAULT_USER_ID, limit));
  }
}
