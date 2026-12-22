import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { localDayKey, normalizeTzOffset } from '../../gamification/rules/game-days.util';
import { clampSanity } from '../../gamification/rules/sanity-rules.util';
import { GameLedgerService } from '../../gamification/services/game-ledger.service';
import { VitalLogService } from '../../gamification/services/vital-log.service';
import { PushService } from '../../notifications-push/push.service';
import { RpgEntity } from '../../rpg/schemas/rpg-entity.schema';
import { SettingsService } from '../../settings/settings.service';
import { DEFAULT_USER_ID } from '../../shared/user/default-user';
import { computeRogueliteRetreat } from '../rules/threat-roguelite.util';
import { CombatSession } from '../schemas/combat-session.schema';

export interface RogueliteRetreatResult {
  triggered: boolean;
  reason?: 'disabled' | 'gentle-mode' | 'alive';
  restoredHp?: number;
  restoredSanity?: number;
  bossRegenAmount?: number;
}

@Injectable()
export class RogueliteService {
  constructor(
    private readonly ledger: GameLedgerService,
    private readonly settingsService: SettingsService,
    private readonly push: PushService,
    @InjectModel(CombatSession.name) private readonly sessionModel: Model<CombatSession>,
    @InjectModel(RpgEntity.name) private readonly entityModel: Model<RpgEntity>,
    private readonly vitals?: VitalLogService,
  ) {}

  async evaluateAndRetreat(
    userId: string = DEFAULT_USER_ID,
    now: Date = new Date(),
  ): Promise<RogueliteRetreatResult> {
    const settings = await this.settingsService.getSettings(userId).catch(() => null);
    if (settings?.gentleMode) {
      return { triggered: false, reason: 'gentle-mode' };
    }
    if (!settings?.rogueliteEnabled) {
      return { triggered: false, reason: 'disabled' };
    }

    const state = await this.ledger.getState(userId);
    const hp = Number(state.hp ?? 100);
    const sanity = clampSanity(state.extra?.sanity);

    const session = await this.sessionModel.findOne({ userId }).exec();
    const entity = session?.entityId ? await this.entityModel.findById(session.entityId).exec() : null;

    const plan = computeRogueliteRetreat({
      hp,
      sanity,
      bossCurrentHp: entity?.status === 'active' ? entity.currentHp : undefined,
      bossMaxHp: entity?.status === 'active' ? entity.maxHp : undefined,
    });

    if (!plan.shouldTrigger) {
      return { triggered: false, reason: 'alive' };
    }

    // Limpa apenas buffs/combos temporários da expedição; preserva Nível, XP, Moedas, Loot, Conquistas e Skill Tree
    await this.ledger.setExtra(userId, {
      sanity: plan.restoredSanity,
      smallWinsUntil: null,
      anchorComboUntil: null,
      lastRetreatAt: now.toISOString(),
    });
    await this.vitals?.record({
      userId,
      vital: 'sanity',
      delta: plan.restoredSanity - sanity,
      value: plan.restoredSanity,
      source: 'app',
      cause: 'retreat',
      occurredAt: now,
    });

    const dayKey = localDayKey(now, normalizeTzOffset(state.tzOffsetMinutes));
    await this.ledger.record({
      userId,
      kind: 'adjustment',
      deltas: {
        hp: plan.hpDelta,
      },
      idempotencyKey: `roguelite:retreat:${userId}:${now.toISOString()}`,
      dayKey,
      occurredAt: now,
      source: { event: 'roguelite.retreat' },
      explanation: [
        'Recuo ao Acampamento (Roguelite): HP e Sanidade restaurados a 70%. Nível, XP, Moedas, Loot e Skill Tree preservados.',
      ],
    });

    if (entity && entity.status === 'active' && plan.nextBossHp !== null) {
      entity.currentHp = plan.nextBossHp;
      await entity.save();
    }

    await this.push.sendPush(
      userId,
      {
        title: 'Recuo ao Acampamento',
        body: 'Você recuou para recuperar 70% de HP e Sanidade. Seu progresso permanente foi preservado.',
        tag: 'roguelite-retreat',
        data: { url: '/' },
      },
      now,
    );

    return {
      triggered: true,
      restoredHp: plan.restoredHp,
      restoredSanity: plan.restoredSanity,
      bossRegenAmount: plan.bossRegenAmount,
    };
  }
}
