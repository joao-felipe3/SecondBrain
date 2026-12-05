import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { GameReward, REWARD_LIMITS } from '../schemas/game-reward.schema';
import { GameLedgerService } from './game-ledger.service';
import { CharacterService } from './character.service';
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
}

export interface RedeemResult {
  reward: RewardView;
  coins: number;
}

const clean = (text: unknown, max: number) =>
  typeof text === 'string' ? text.trim().slice(0, max) : '';

/** Cadastro de recompensas (item 6) e a loja (item 7): trocar moedas pelo que o usuário mesmo definiu. */
@Injectable()
export class RewardsService {
  constructor(
    @InjectModel(GameReward.name) private readonly rewards: Model<GameReward>,
    private readonly ledger: GameLedgerService,
    private readonly character: CharacterService,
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

  private view(doc: GameReward, boughtThisWeek: number): RewardView {
    return {
      id: String(doc._id),
      name: doc.name,
      description: doc.description ?? '',
      price: doc.price,
      weeklyLimit: doc.weeklyLimit ?? 0,
      active: doc.active !== false,
      boughtThisWeek,
    };
  }

  private async findOwn(userId: string, id: string): Promise<GameReward> {
    if (!Types.ObjectId.isValid(id)) throw new NotFoundException('Recompensa não encontrada.');
    const doc = await this.rewards.findOne({ _id: id, userId });
    if (!doc) throw new NotFoundException('Recompensa não encontrada.');
    return doc;
  }

  async list(userId: string, now: Date = new Date()): Promise<RewardView[]> {
    const docs = await this.rewards.find({ userId }).sort({ createdAt: 1, _id: 1 });
    return Promise.all(
      docs.map(async (doc) => this.view(doc, await this.boughtThisWeek(userId, String(doc._id), now))),
    );
  }

  async create(userId: string, dto: CreateRewardDto): Promise<RewardView> {
    const name = clean(dto?.name, REWARD_LIMITS.nameMax);
    if (!name) throw new BadRequestException('A recompensa precisa de um nome.');
    if ((await this.rewards.countDocuments({ userId })) >= REWARD_LIMITS.maxPerUser) {
      throw new BadRequestException(`No máximo ${REWARD_LIMITS.maxPerUser} recompensas.`);
    }
    const doc = await this.rewards.create({
      userId,
      name,
      description: clean(dto.description, REWARD_LIMITS.descriptionMax),
      price: dto.price,
      weeklyLimit: dto.weeklyLimit ?? 0,
      active: dto.active ?? true,
    });
    return this.view(doc, 0);
  }

  async update(userId: string, id: string, dto: UpdateRewardDto): Promise<RewardView> {
    const doc = await this.findOwn(userId, id);
    if (dto.name !== undefined) {
      const name = clean(dto.name, REWARD_LIMITS.nameMax);
      if (!name) throw new BadRequestException('A recompensa precisa de um nome.');
      doc.name = name;
    }
    if (dto.description !== undefined)
      doc.description = clean(dto.description, REWARD_LIMITS.descriptionMax);
    if (dto.price !== undefined) doc.price = dto.price;
    if (dto.weeklyLimit !== undefined) doc.weeklyLimit = dto.weeklyLimit;
    if (dto.active !== undefined) doc.active = dto.active;
    await doc.save();
    return this.view(doc, await this.boughtThisWeek(userId, id, new Date()));
  }

  async remove(userId: string, id: string): Promise<{ deleted: true }> {
    const doc = await this.findOwn(userId, id);
    await doc.deleteOne();
    return { deleted: true };
  }

  /**
   * Compra na loja: precisa de saldo, da recompensa ativa e do limite da semana. Saldo e limite são conferidos na
   * mesma fila do usuário, então duas compras ao mesmo tempo não passam do saldo. Pausado também compra (é gasto
   * voluntário); desligado, não.
   */
  async redeem(userId: string, id: string, now: Date = new Date()): Promise<RedeemResult> {
    if ((await this.character.status(userId)) === 'disabled') {
      throw new BadRequestException('A gamificação está desligada.');
    }
    const doc = await this.findOwn(userId, id);
    if (doc.active === false) throw new BadRequestException('Esta recompensa está desativada.');
    const { today } = await this.weekBounds(userId, now);

    const result = await this.ledger.recordGuarded(
      {
        userId,
        kind: 'reward-redeemed',
        deltas: { coins: -doc.price },
        idempotencyKey: `reward-redeemed:${userId}:${id}:${now.toISOString()}`,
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
    return {
      reward: this.view(doc, await this.boughtThisWeek(userId, id, now)),
      coins: result.totals.coins,
    };
  }
}
