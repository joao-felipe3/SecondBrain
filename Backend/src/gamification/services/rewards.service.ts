import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { cleanLockSources } from '../rules/lock-source-input.util';
import {
  isLoosening,
  looseningDay,
  sourceKey,
  type LockSource,
  type UnlockTerms,
} from '../rules/source-lock.util';
import { GameReward, REWARD_LIMITS, type PendingRewardChange } from '../schemas/game-reward.schema';
import { GameLedgerService } from './game-ledger.service';
import { CharacterService } from './character.service';
import { RewardPassesService } from './reward-passes.service';
import { SourceLockService } from './source-lock.service';
import { localDayKey, normalizeTzOffset } from '../rules/game-days.util';
import { weekStart } from '../rules/bonus-rules.util';
import type { CreateRewardDto, UpdateRewardDto } from '../dto/reward.dto';

export interface RewardView {
  id: string;
  name: string;
  description: string;
  price: number;
  weeklyLimit: number;
  active: boolean;
  /** Compras nesta semana (segunda a domingo, no dia local). */
  boughtThisWeek: number;
  /** Sites, apps ou canais do YouTube que ela abre; vazio = fora da tela. */
  sources: LockSource[];
  /** Duração do passe; 0 fora da tela. */
  minutes: number;
  /** Dia em que passa a poder ser resgatada, se ainda não pode. */
  availableFrom: string | null;
  /** Mudança que afrouxa a trava e só vale a partir de `fromDay`. */
  pending: PendingRewardChange | null;
}

export interface RedeemResult {
  reward: RewardView;
  coins: number;
}

const clean = (text: unknown, max: number) =>
  typeof text === 'string' ? text.trim().slice(0, max) : '';

const termsOf = (doc: GameReward): UnlockTerms => ({
  active: doc.active !== false,
  sources: (doc.sources ?? []).map(({ matchType, pattern }) => ({ matchType, pattern })),
  minutes: doc.minutes ?? 0,
  price: doc.price,
  weeklyLimit: doc.weeklyLimit ?? 0,
});

const TERM_FIELDS = ['active', 'price', 'weeklyLimit', 'minutes', 'sources'] as const;

/** O combinado depois da edição. Sem fontes não há passe, e com fontes o passe precisa de duração. */
function nextTerms(before: UnlockTerms, dto: UpdateRewardDto): UnlockTerms {
  const sources = dto.sources ? cleanLockSources(dto.sources) : before.sources;
  const minutes = sources.length ? (dto.minutes ?? before.minutes) : 0;
  if (sources.length && !minutes) {
    throw new BadRequestException('Diga por quantos minutos a recompensa abre a fonte.');
  }
  return {
    active: dto.active ?? before.active,
    price: dto.price ?? before.price,
    weeklyLimit: dto.weeklyLimit ?? before.weeklyLimit,
    minutes,
    sources,
  };
}

/** Cadastro de recompensas (item 6) e a loja (item 7): trocar moedas pelo que o usuário mesmo definiu. */
@Injectable()
export class RewardsService {
  constructor(
    @InjectModel(GameReward.name) private readonly rewards: Model<GameReward>,
    private readonly ledger: GameLedgerService,
    private readonly character: CharacterService,
    private readonly lock: SourceLockService,
    private readonly passes: RewardPassesService,
  ) {}

  private async weekBounds(userId: string, now: Date) {
    const state = await this.ledger.getState(userId);
    const today = localDayKey(now, normalizeTzOffset(state.tzOffsetMinutes));
    return { today, from: weekStart(today) };
  }

  private async boughtThisWeek(userId: string, rewardId: string, now: Date): Promise<number> {
    const { from, today } = await this.weekBounds(userId, now);
    return this.ledger.count(userId, {
      kind: 'reward-redeemed',
      'meta.rewardId': rewardId,
      dayKey: { $gte: from, $lte: today },
    });
  }

  private view(doc: GameReward, boughtThisWeek: number, today: string): RewardView {
    const { sources, minutes } = termsOf(doc);
    return {
      id: String(doc._id),
      name: doc.name,
      description: doc.description ?? '',
      price: doc.price,
      weeklyLimit: doc.weeklyLimit ?? 0,
      active: doc.active !== false,
      boughtThisWeek,
      sources,
      minutes,
      availableFrom: doc.availableFrom && doc.availableFrom > today ? doc.availableFrom : null,
      pending: doc.pending ?? null,
    };
  }

  private async findOwn(userId: string, id: string): Promise<GameReward> {
    if (!Types.ObjectId.isValid(id)) throw new NotFoundException('Recompensa não encontrada.');
    const doc = await this.rewards.findOne({ _id: id, userId });
    if (!doc) throw new NotFoundException('Recompensa não encontrada.');
    return doc;
  }

  /** As fontes que outras recompensas ativas já trancam. */
  private async lockedElsewhere(userId: string, id?: string): Promise<Set<string>> {
    return new Set((await this.lock.lockedSources(userId, id)).map(sourceKey));
  }

  async list(userId: string, now: Date = new Date()): Promise<RewardView[]> {
    await this.lock.settleRewards(userId, now);
    const today = await this.lock.today(userId, now);
    const docs = await this.rewards.find({ userId }).sort({ createdAt: 1, _id: 1 });
    return Promise.all(
      docs.map(async (doc) =>
        this.view(doc, await this.boughtThisWeek(userId, String(doc._id), now), today),
      ),
    );
  }

  async create(userId: string, dto: CreateRewardDto, now: Date = new Date()): Promise<RewardView> {
    const name = clean(dto?.name, REWARD_LIMITS.nameMax);
    if (!name) throw new BadRequestException('A recompensa precisa de um nome.');
    if ((await this.rewards.countDocuments({ userId })) >= REWARD_LIMITS.maxPerUser) {
      throw new BadRequestException(`No máximo ${REWARD_LIMITS.maxPerUser} recompensas.`);
    }
    const terms = nextTerms(
      { active: true, sources: [], minutes: 0, price: dto.price, weeklyLimit: 0 },
      dto,
    );
    const today = await this.lock.today(userId, now);
    // uma recompensa nova e barata para uma fonte já trancada seria um atalho: ela vale a partir de amanhã
    const waits =
      (await this.lock.isOn(userId, now)) &&
      isLoosening(null, terms, await this.lockedElsewhere(userId));
    const doc = await this.rewards.create({
      userId,
      name,
      description: clean(dto.description, REWARD_LIMITS.descriptionMax),
      ...terms,
      availableFrom: waits ? looseningDay(today) : null,
    });
    return this.view(doc, 0, today);
  }

  /** Endurecer vale na hora. Com a trava ligada, o que afrouxa espera o dia seguinte (RF9). */
  async update(
    userId: string,
    id: string,
    dto: UpdateRewardDto,
    now: Date = new Date(),
  ): Promise<RewardView> {
    await this.lock.settleRewards(userId, now);
    const today = await this.lock.today(userId, now);
    const doc = await this.findOwn(userId, id);
    if (dto.name !== undefined) {
      const name = clean(dto.name, REWARD_LIMITS.nameMax);
      if (!name) throw new BadRequestException('A recompensa precisa de um nome.');
      doc.name = name;
    }
    if (dto.description !== undefined)
      doc.description = clean(dto.description, REWARD_LIMITS.descriptionMax);
    if (TERM_FIELDS.some((field) => dto[field] !== undefined)) {
      const before = termsOf(doc);
      const after = nextTerms(before, dto);
      const waits =
        (await this.lock.isOn(userId, now)) &&
        isLoosening(before, after, await this.lockedElsewhere(userId, id));
      if (waits) doc.pending = { ...after, fromDay: looseningDay(today) };
      else doc.set({ ...after, pending: null });
    }
    await doc.save();
    return this.view(doc, await this.boughtThisWeek(userId, id, now), today);
  }

  /** Apagar uma recompensa que tranca uma fonte também a abre: com a trava ligada, só vale amanhã. */
  async remove(
    userId: string,
    id: string,
    now: Date = new Date(),
  ): Promise<{ deleted: boolean; fromDay?: string }> {
    const doc = await this.findOwn(userId, id);
    const before = termsOf(doc);
    if (
      (await this.lock.isOn(userId, now)) &&
      isLoosening(before, { ...before, active: false }, await this.lockedElsewhere(userId, id))
    ) {
      const fromDay = looseningDay(await this.lock.today(userId, now));
      doc.pending = { fromDay, remove: true };
      await doc.save();
      return { deleted: false, fromDay };
    }
    await doc.deleteOne();
    return { deleted: true };
  }

  /**
   * Compra na loja: precisa de saldo, da recompensa ativa e do limite da semana. Saldo e limite são conferidos na
   * mesma fila do usuário, então duas compras ao mesmo tempo não passam do saldo. Pausado também compra (é gasto
   * voluntário); desligado, não.
   */
  async redeem(
    userId: string,
    id: string,
    now: Date = new Date(),
    requestId?: string,
  ): Promise<RedeemResult> {
    await this.lock.settleRewards(userId, now);
    if ((await this.character.status(userId)) === 'disabled') {
      throw new BadRequestException('A gamificação está desligada.');
    }
    const doc = await this.findOwn(userId, id);
    if (doc.active === false) throw new BadRequestException('Esta recompensa está desativada.');
    const { today } = await this.weekBounds(userId, now);
    const key = `reward-redeemed:${userId}:${id}:${requestId ?? now.toISOString()}`;
    const opens = doc.sources?.length > 0;
    if (requestId && (await this.ledger.has(key))) {
      // o mesmo clique de novo: já foi cobrado, então só confere que o passe existe
      if (opens) await this.passes.issue(userId, doc, key);
      const { coins } = await this.ledger.getState(userId);
      return { reward: this.view(doc, await this.boughtThisWeek(userId, id, now), today), coins };
    }
    if (opens) await this.assertPassFits(userId, doc, today, now);

    const result = await this.ledger.recordGuarded(
      {
        userId,
        kind: 'reward-redeemed',
        deltas: { coins: -doc.price },
        idempotencyKey: key,
        dayKey: today,
        occurredAt: now,
        source: { event: 'reward.redeemed', refId: id },
        explanation: [`Recompensa: ${doc.name}`],
        meta: { rewardId: id, name: doc.name, price: doc.price },
      },
      async (totals) => {
        if (doc.weeklyLimit > 0 && (await this.boughtThisWeek(userId, id, now)) >= doc.weeklyLimit) {
          return `Limite da semana atingido (${doc.weeklyLimit}).`;
        }
        if (totals.coins < doc.price) {
          const missing = doc.price - totals.coins;
          return missing === 1
            ? 'Falta 1 moeda para esta recompensa.'
            : `Faltam ${missing} moedas para esta recompensa.`;
        }
        return null;
      },
    );
    if (!result) throw new BadRequestException('Compra repetida: tente de novo.');
    if ('refused' in result) throw new BadRequestException(result.refused);
    if (opens) await this.passes.issue(userId, doc, key);
    return {
      reward: this.view(doc, await this.boughtThisWeek(userId, id, now), today),
      coins: result.totals.coins,
    };
  }

  /** Antes de cobrar: um passe que nunca caberia num dia não pode ser vendido. */
  private async assertPassFits(userId: string, doc: GameReward, today: string, now: Date) {
    if (doc.availableFrom && doc.availableFrom > today) {
      throw new BadRequestException(
        'Esta recompensa abre uma fonte já trancada: ela vale a partir de amanhã.',
      );
    }
    const { dailyLimitMinutes } = await this.lock.terms(userId, now);
    if (doc.minutes > dailyLimitMinutes) {
      throw new BadRequestException(
        `Este passe tem ${doc.minutes} min, e o limite por dia é ${dailyLimitMinutes}.`,
      );
    }
  }
}
