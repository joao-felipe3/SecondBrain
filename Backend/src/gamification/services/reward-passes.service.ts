import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { LOCK_TUNING, remainingAt, runningUntil, type LockSource } from '../rules/source-lock.util';
import { GameReward } from '../schemas/game-reward.schema';
import { RewardPass, type PassKind } from '../schemas/reward-pass.schema';
import { GameLedgerService } from './game-ledger.service';
import { SourceLockService } from './source-lock.service';

export interface PassView {
  id: string;
  kind: PassKind;
  rewardId: string;
  name: string;
  sources: LockSource[];
  minutes: number;
  remainingMs: number;
  /** ms desde 1970; `null` parado. */
  runningUntil: number | null;
  /** Já começou hoje: o que sobra só vale até o fim do dia. */
  started: boolean;
}

export interface PassesView {
  passes: PassView[];
  /** Minutos dos passes pagos que começaram hoje. */
  usedMinutes: number;
  freeAvailable: boolean;
}

export interface PassTotals {
  /** Minutos abertos de verdade, com passe pago ou grátis. */
  minutes: number;
  free: number;
}

/** Os passes (RF11 a RF16): o tempo só corre depois de "Começar" e para quando o foco pede a vez. */
@Injectable()
export class RewardPassesService {
  constructor(
    @InjectModel(RewardPass.name) private readonly passes: Model<RewardPass>,
    @InjectModel(GameReward.name) private readonly rewards: Model<GameReward>,
    private readonly ledger: GameLedgerService,
    private readonly lock: SourceLockService,
  ) {}

  /** O passe de uma compra. A mesma compra repetida não cria outro. */
  async issue(userId: string, reward: GameReward, key: string): Promise<void> {
    await this.passes
      .updateOne(
        { userId: String(userId), key },
        {
          $setOnInsert: {
            kind: 'paid',
            rewardId: String(reward._id),
            name: reward.name,
            sources: reward.sources.map(({ matchType, pattern }) => ({ matchType, pattern })),
            minutes: reward.minutes,
            remainingMs: reward.minutes * 60_000,
          },
        },
        { upsert: true },
      )
      .exec();
  }

  private view(doc: RewardPass, now: Date): PassView {
    const remainingMs = remainingAt(doc, now);
    return {
      id: String(doc._id),
      kind: doc.kind,
      rewardId: doc.rewardId,
      name: doc.name,
      sources: doc.sources.map(({ matchType, pattern }) => ({ matchType, pattern })),
      minutes: doc.minutes,
      remainingMs,
      runningUntil: remainingMs > 0 ? runningUntil(doc) : null,
      started: doc.startedDay !== null,
    };
  }

  /** Os que ainda servem: nunca começados, ou começados hoje e com tempo sobrando. */
  async overview(userId: string, now: Date = new Date()): Promise<PassesView> {
    const today = await this.lock.today(userId, now);
    const docs = await this.passes
      .find({ userId: String(userId), $or: [{ startedDay: null }, { startedDay: today }] })
      .sort({ createdAt: 1, _id: 1 })
      .exec();
    const startedToday = docs.filter((doc) => doc.startedDay === today);
    return {
      passes: docs.map((doc) => this.view(doc, now)).filter((pass) => pass.remainingMs > 0),
      usedMinutes: startedToday
        .filter((doc) => doc.kind === 'paid')
        .reduce((sum, doc) => sum + doc.minutes, 0),
      freeAvailable: !startedToday.some((doc) => doc.kind === 'free'),
    };
  }

  private async assertCanRun(userId: string, view: PassesView, now: Date): Promise<number> {
    const { current, dailyLimitMinutes } = await this.lock.state(userId, now);
    if (!current) throw new BadRequestException('As fontes estão abertas agora: guarde o passe.');
    if (view.passes.some((pass) => pass.runningUntil !== null)) {
      throw new BadRequestException('Já há um passe correndo.');
    }
    return dailyLimitMinutes;
  }

  /** Começa um passe, ou continua o que o foco interrompeu. Na fila da pessoa: dois cliques não abrem dois. */
  start(userId: string, passId: string, now: Date = new Date()): Promise<PassesView> {
    return this.ledger.enqueue(userId, async () => {
      const view = await this.overview(userId, now);
      const pass = view.passes.find((candidate) => candidate.id === passId);
      if (!pass) throw new NotFoundException('Este passe não existe mais.');
      const limit = await this.assertCanRun(userId, view, now);
      if (!pass.started && pass.kind === 'paid' && view.usedMinutes + pass.minutes > limit) {
        const left = Math.max(0, limit - view.usedMinutes);
        throw new BadRequestException(
          `O limite de hoje é ${limit} min e sobram ${left}. O passe fica guardado.`,
        );
      }
      await this.passes
        .updateOne(
          { _id: passId, userId: String(userId) },
          { $set: { runningSince: now, startedDay: await this.lock.today(userId, now) } },
        )
        .exec();
      return this.overview(userId, now);
    });
  }

  /** O passe grátis do dia, para a fonte escolhida. Já nasce correndo e não pergunta por quê (RF16). */
  startFree(userId: string, rewardId: string, now: Date = new Date()): Promise<PassesView> {
    return this.ledger.enqueue(userId, async () => {
      const view = await this.overview(userId, now);
      if (!view.freeAvailable) {
        throw new BadRequestException('O passe grátis de hoje já foi usado. Amanhã tem outro.');
      }
      const reward = Types.ObjectId.isValid(rewardId)
        ? await this.rewards.findOne({ _id: rewardId, userId, active: { $ne: false } })
        : null;
      if (!reward?.sources?.length) throw new NotFoundException('Escolha uma fonte trancada.');
      await this.assertCanRun(userId, view, now);
      const today = await this.lock.today(userId, now);
      await this.passes.create({
        userId: String(userId),
        key: `free:${today}`,
        kind: 'free',
        rewardId,
        name: reward.name,
        sources: reward.sources.map(({ matchType, pattern }) => ({ matchType, pattern })),
        minutes: LOCK_TUNING.freePassMinutes,
        remainingMs: LOCK_TUNING.freePassMinutes * 60_000,
        runningSince: now,
        startedDay: today,
      });
      return this.overview(userId, now);
    });
  }

  /** O foco ou um contrato começou: o relógio para e o que falta espera por um novo "Começar" (RF14). */
  hold(userId: string, at: Date = new Date()): Promise<void> {
    return this.ledger.enqueue(userId, async () => {
      const running = await this.passes
        .find({ userId: String(userId), runningSince: { $ne: null } })
        .exec();
      for (const doc of running) {
        doc.remainingMs = remainingAt(doc, at);
        doc.runningSince = null;
        await doc.save();
      }
    });
  }

  /** Para o relatório da semana. */
  async totalsSince(userId: string, day: string, now: Date = new Date()): Promise<PassTotals> {
    const docs = await this.passes.find({ userId: String(userId), startedDay: { $gte: day } }).exec();
    const usedMs = docs.reduce((sum, doc) => sum + doc.minutes * 60_000 - remainingAt(doc, now), 0);
    return {
      minutes: Math.round(usedMs / 60_000),
      free: docs.filter((doc) => doc.kind === 'free').length,
    };
  }
}
