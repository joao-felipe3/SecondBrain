import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { GameLedgerEntry, type LedgerKind } from '../schemas/game-ledger.schema';
import { CharacterState } from '../schemas/character-state.schema';
import {
  applyEntry,
  foldEntries,
  type CharacterTotals,
  type LedgerDeltas,
} from '../rules/character-projection.util';
import { REWARD_TUNING, RULES_VERSION, levelForXp } from '../rules/reward-rules.util';
import {
  DomainEventBus,
  DomainEvents,
  GameLevelUpEvent,
  GameRewardGrantedEvent,
} from '../../shared/events';

export interface RecordInput {
  userId: string;
  kind: LedgerKind;
  deltas: Partial<LedgerDeltas>;
  idempotencyKey: string;
  dayKey: string;
  occurredAt: Date;
  source?: { event?: string; refId?: string };
  explanation?: string[];
  modifiers?: string[];
  meta?: Record<string, unknown>;
}

export interface RecordResult {
  totals: CharacterTotals;
  fromLevel: number;
  toLevel: number;
}

const DUPLICATE_KEY = 11000;

/** De onde vêm as perdas dos dias fechados (`HpService`). */
export const HP_SETTLE = 'hp.settle';

const revertKey = (idempotencyKey: string) => `revert:${idempotencyKey}`;

/**
 * Ganhos que viram "último ganho" no snapshot (para comemorar um bônus surpresa). Missões e conquistas ficam de fora:
 * são pagas na leitura do snapshot e apagariam o ganho da tarefa que acabou de ser concluída.
 */
const LAST_REWARD_KINDS: readonly string[] = ['task-completed', 'focus-session'];

const totalsOf = (state: Partial<CharacterState> | null): CharacterTotals => ({
  xp: Number(state?.xp) || 0,
  coins: Number(state?.coins) || 0,
  hp: Number(state?.hp ?? REWARD_TUNING.maxHp),
  maxHp: Number(state?.maxHp) || REWARD_TUNING.maxHp,
  entries: Number(state?.entries) || 0,
});

const clean = (deltas: Partial<LedgerDeltas>): LedgerDeltas => ({
  xp: Math.round(Number(deltas.xp) || 0),
  coins: Math.round(Number(deltas.coins) || 0),
  hp: Math.round(Number(deltas.hp) || 0),
});

/**
 * Livro-razão do jogo e a projeção do personagem. Cada usuário tem uma fila: os lançamentos dele são aplicados um por
 * vez, na ordem, então a projeção incremental é igual ao `rebuild` (a mesma dobra, `applyEntry`).
 */
@Injectable()
export class GameLedgerService {
  private readonly logger = new Logger(GameLedgerService.name);
  private readonly queues = new Map<string, Promise<unknown>>();

  constructor(
    @InjectModel(GameLedgerEntry.name) private readonly ledger: Model<GameLedgerEntry>,
    @InjectModel(CharacterState.name) private readonly states: Model<CharacterState>,
    private readonly events: DomainEventBus,
  ) {}

  /** Roda `job` depois dos trabalhos anteriores do mesmo usuário (um erro não trava a fila). */
  enqueue<T>(userId: string, job: () => Promise<T>): Promise<T> {
    const previous = this.queues.get(userId) ?? Promise.resolve();
    const next = previous.catch(() => undefined).then(job);
    const tail = next.catch(() => undefined);
    this.queues.set(userId, tail);
    void tail.then(() => {
      if (this.queues.get(userId) === tail) this.queues.delete(userId);
    });
    return next;
  }

  /** Estado do personagem (criado na primeira vez). */
  async getState(userId: string): Promise<CharacterState> {
    const found = await this.states.findOne({ userId });
    if (found) return found;
    try {
      return await this.states.create({ userId });
    } catch (error) {
      if ((error as { code?: number })?.code === DUPLICATE_KEY) {
        return (await this.states.findOne({ userId })) as CharacterState;
      }
      throw error;
    }
  }

  /** Já existe lançamento com esta chave? */
  async has(idempotencyKey: string): Promise<boolean> {
    return Boolean(await this.ledger.exists({ idempotencyKey }));
  }

  /** Quantos lançamentos do usuário batem com o filtro (ex.: triviais do dia). */
  count(userId: string, filter: Record<string, unknown>): Promise<number> {
    return this.ledger.countDocuments({ ...filter, userId });
  }

  /** Tipos de lançamento que contam como "ação" (para a graça do HP e o streak). */
  static readonly ACTION_KINDS = ['task-completed', 'upkeep-completed', 'focus-session'] as const;

  /**
   * O filtro dos lançamentos que contam como ação: os tipos acima e o trabalho sem cronômetro confirmado, que entra
   * no razão como `bonus`. O que foi desfeito não conta.
   */
  async actionFilter(userId: string): Promise<Record<string, unknown>> {
    const tracked = { 'source.event': DomainEvents.PomodoroSessionTracked };
    const undone = await this.ledger.distinct('source.refId', {
      userId,
      kind: 'adjustment',
      ...tracked,
    });
    return {
      $or: [
        { kind: { $in: [...GameLedgerService.ACTION_KINDS] } },
        { kind: 'bonus', ...tracked, 'source.refId': { $nin: undone } },
      ],
    };
  }

  /** Dias (AAAA-MM-DD) com alguma ação entre `from` e `to`, inclusive, em ordem crescente. */
  async actionDays(userId: string, from: string, to: string): Promise<string[]> {
    const days = await this.ledger.distinct('dayKey', {
      ...(await this.actionFilter(userId)),
      userId,
      dayKey: { $gte: from, $lte: to },
    });
    return days.sort();
  }

  /** Dias distintos (AAAA-MM-DD) dos lançamentos do usuário que batem com o filtro. */
  async distinctDays(userId: string, filter: Record<string, unknown>): Promise<string[]> {
    const days = await this.ledger.distinct('dayKey', { ...filter, userId });
    return days.sort();
  }

  /** O dia da última ação antes de `day` (exclusive), ou `null`. */
  async lastActionDayBefore(userId: string, day: string): Promise<string | null> {
    const last = await this.ledger
      .findOne({
        ...(await this.actionFilter(userId)),
        userId,
        dayKey: { $lt: day },
      })
      .sort({ dayKey: -1 })
      .select({ dayKey: 1 })
      .lean();
    return last?.dayKey ?? null;
  }

  /** Grava campos de `extra` do estado (check-in, acerto do HP...). */
  async setExtra(userId: string, patch: Record<string, unknown>): Promise<void> {
    await this.getState(userId);
    const $set = Object.fromEntries(Object.entries(patch).map(([k, v]) => [`extra.${k}`, v]));
    await this.states.updateOne({ userId }, { $set });
  }

  /** Ids dos itens do herói que já caíram como butim (não caem de novo). */
  async lootItemIds(userId: string): Promise<string[]> {
    const ids = await this.ledger.distinct('meta.loot.itemId', { userId, kind: 'bonus' });
    return ids.filter((id): id is string => typeof id === 'string' && id.length > 0);
  }

  /** Butins mais recentes, do mais novo para o mais velho (o cliente anuncia o que ainda não viu). */
  async lootDrops(userId: string, limit = 10) {
    const rows = await this.ledger
      .find({ userId, kind: 'bonus', 'meta.loot': { $exists: true } })
      .sort({ createdAt: -1, _id: -1 })
      .limit(Math.min(200, Math.max(1, Math.floor(limit))))
      .lean();
    return rows.map((row) => {
      const loot = (row.meta?.loot ?? {}) as Record<string, unknown>;
      return {
        id: row.idempotencyKey,
        rarity: typeof loot.rarity === 'string' ? loot.rarity : 'comum',
        kind: typeof loot.kind === 'string' ? loot.kind : 'coins',
        itemId: typeof loot.itemId === 'string' ? loot.itemId : null,
        coins: Number(row.deltas?.coins) || 0,
        xp: Number(row.deltas?.xp) || 0,
        taskName: typeof loot.taskName === 'string' ? loot.taskName : '',
        prevention: loot.prevention === true,
        at: (row as { createdAt?: Date }).createdAt?.toISOString() ?? null,
      };
    });
  }

  /** Lançamentos mais recentes (para "por que ganhei isso"). */
  recent(userId: string, limit = 20) {
    const safe = Math.min(100, Math.max(1, Math.floor(Number(limit) || 20)));
    return this.ledger.find({ userId }).sort({ createdAt: -1, _id: -1 }).limit(safe).lean();
  }

  /** Lançamentos que mexeram no HP desde o dia `from`, do mais antigo para o mais novo. */
  hpChanges(userId: string, from: string) {
    return this.ledger
      .find({ userId: String(userId), dayKey: { $gte: from }, 'deltas.hp': { $ne: 0 } })
      .sort({ occurredAt: 1, _id: 1 })
      .select({ dayKey: 1, deltas: 1, explanation: 1, occurredAt: 1 })
      .lean();
  }

  /** As perdas dos dias fechados que ainda estão de pé: as já devolvidas ficam de fora. */
  async standingLosses(userId: string, from: string, to: string) {
    const rows = await this.ledger
      .find({
        userId: String(userId),
        dayKey: { $gte: from, $lte: to },
        'source.event': HP_SETTLE,
      })
      .sort({ dayKey: 1 })
      .select({ dayKey: 1, deltas: 1, idempotencyKey: 1 })
      .lean();
    const returned = new Set(rows.map(({ idempotencyKey }) => idempotencyKey));
    return rows
      .filter(({ deltas, idempotencyKey }) => deltas.hp < 0 && !returned.has(revertKey(idempotencyKey)))
      .map(({ dayKey }) => ({ day: dayKey }));
  }

  /**
   * Já há um ganho de foco (ou de estudo) que cobre parte deste intervalo? Serve para o mesmo tempo não render duas
   * vezes quando o pomodoro roda junto com o cronômetro da Academia.
   */
  async hasFocusBetween(userId: string, from: Date, to: Date): Promise<boolean> {
    const rows = await this.ledger
      .find({ userId, kind: 'focus-session', occurredAt: { $gt: from } })
      .select({ occurredAt: 1, meta: 1 })
      .lean();
    return rows.some((row) => {
      const minutes = Number(row.meta?.minutes ?? 0);
      return new Date(row.occurredAt).getTime() - minutes * 60_000 < to.getTime();
    });
  }

  /** Há um ganho de estudo que terminou exatamente neste instante? */
  async hasStudyEndingAt(userId: string, endedAt: Date): Promise<boolean> {
    return Boolean(
      await this.ledger.exists({
        userId,
        occurredAt: endedAt,
        'source.event': DomainEvents.StudySessionLogged,
      }),
    );
  }

  /** Lançamentos usados na verificação de evidência real da Skill Tree. */
  async evidenceEntries(userId: string) {
    return this.ledger
      .find({ ...(await this.actionFilter(userId)), userId })
      .select({ kind: 1, dayKey: 1, meta: 1 })
      .lean();
  }

  /**
   * Grava um lançamento e atualiza a projeção. Devolve `null` quando a chave já existia (evento repetido): nada muda.
   */
  record(input: RecordInput): Promise<RecordResult | null> {
    return this.enqueue(input.userId, () => this.recordNow(input));
  }

  /**
   * Grava só se a guarda deixar, olhando os totais na mesma fila do usuário (sem corrida entre duas compras). A guarda
   * devolve a mensagem de recusa, ou `null` para seguir.
   */
  recordGuarded(
    input: RecordInput,
    guard: (totals: CharacterTotals) => Promise<string | null> | string | null,
  ): Promise<RecordResult | { refused: string } | null> {
    return this.enqueue(input.userId, async () => {
      const refused = await guard(totalsOf(await this.getState(input.userId)));
      if (refused) return { refused };
      return this.recordNow(input);
    });
  }

  /** Desfaz um lançamento com outro de sinal contrário, uma vez só. Sem o original, não faz nada. */
  async revert(userId: string, idempotencyKey: string, explanation: string): Promise<void> {
    const entry = await this.ledger.findOne({ userId, idempotencyKey }).lean();
    if (!entry) return;
    const { xp = 0, coins = 0, hp = 0 } = entry.deltas;
    await this.record({
      userId,
      kind: 'adjustment',
      deltas: { xp: -xp, coins: -coins, hp: -hp },
      idempotencyKey: revertKey(idempotencyKey),
      dayKey: entry.dayKey,
      occurredAt: entry.occurredAt,
      source: entry.source,
      explanation: [explanation],
      meta: entry.meta,
    });
  }

  private async recordNow(input: RecordInput): Promise<RecordResult | null> {
    if (await this.has(input.idempotencyKey)) return null;
    const deltas = clean(input.deltas);
    const state = await this.getState(input.userId);
    try {
      await this.ledger.create({
        userId: input.userId,
        kind: input.kind,
        deltas,
        source: input.source ?? {},
        idempotencyKey: input.idempotencyKey,
        rulesVersion: RULES_VERSION,
        dayKey: input.dayKey,
        occurredAt: input.occurredAt,
        explanation: input.explanation ?? [],
        modifiers: input.modifiers ?? [],
        meta: input.meta ?? {},
      });
    } catch (error) {
      if ((error as { code?: number })?.code === DUPLICATE_KEY) return null;
      throw error;
    }

    const before = totalsOf(state);
    const totals = applyEntry(before, deltas);
    const gained = (deltas.xp || deltas.coins) && LAST_REWARD_KINDS.includes(input.kind);
    await this.states.updateOne(
      { userId: input.userId },
      {
        $set: {
          xp: totals.xp,
          coins: totals.coins,
          hp: totals.hp,
          entries: totals.entries,
          // o último ganho fica à mão para o cliente comemorar um bônus surpresa
          ...(gained
            ? {
                'extra.lastReward': {
                  key: input.idempotencyKey,
                  kind: input.kind,
                  deltas,
                  explanation: input.explanation ?? [],
                  modifiers: input.modifiers ?? [],
                  at: new Date().toISOString(),
                },
              }
            : {}),
        },
      },
    );

    const fromLevel = levelForXp(before.xp);
    const toLevel = levelForXp(totals.xp);
    if (deltas.xp || deltas.coins || deltas.hp) {
      this.events.publish(
        DomainEvents.GameRewardGranted,
        new GameRewardGrantedEvent(
          input.userId,
          input.kind,
          deltas,
          input.explanation ?? [],
          input.idempotencyKey,
        ),
      );
    }
    if (toLevel > fromLevel) {
      this.events.publish(
        DomainEvents.GameLevelUp,
        new GameLevelUpEvent(input.userId, fromLevel, toLevel),
      );
    }
    return { totals, fromLevel, toLevel };
  }

  /** Refaz a projeção dobrando o razão inteiro, na ordem em que os lançamentos entraram. */
  rebuild(userId: string): Promise<CharacterTotals> {
    return this.enqueue(userId, async () => {
      const state = await this.getState(userId);
      const entries = await this.ledger
        .find({ userId })
        .sort({ createdAt: 1, _id: 1 })
        .select({ deltas: 1 })
        .lean();
      const totals = foldEntries(entries, totalsOf(state).maxHp);
      await this.states.updateOne(
        { userId },
        { $set: { xp: totals.xp, coins: totals.coins, hp: totals.hp, entries: totals.entries } },
      );
      this.logger.log(`Projeção refeita para ${userId}: ${totals.entries} lançamento(s).`);
      return totals;
    });
  }
}
