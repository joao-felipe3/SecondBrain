import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model } from 'mongoose';
import {
  ContractRewardsService,
  type ContractStakes,
} from '../../gamification/services/contract-rewards.service';
import { SettingsService } from '../../settings/settings.service';
import type { ContractEventDto, CreateFocusContractDto } from '../dto/focus-contract.dto';
import type { GuardianChoiceDto } from '../dto/guardian.dto';
import { DOPAMINE_CATEGORY_LABELS, type DopamineCategoryId } from '../rules/dopamine-sources.util';
import {
  BREACH_LABELS,
  contractState,
  DEFAULT_CONTRACT_APP_ACTION,
  EXIT_PHRASE,
  EXIT_WEEK_MS,
  exitWindow,
  FIXED_ALLOWLIST,
  isExitPhrase,
  MAX_AHEAD_MS,
  MAX_CONTRACT_MS,
  MIN_CONTRACT_MS,
  START_TOLERANCE_MS,
  type BreachKind,
  type ContractAppAction,
  type ContractSyncView,
  type FrozenLists,
  type ContractOutcome,
  type ContractState,
  type FixedAllowlistGroup,
} from '../rules/focus-contract.util';
import { FocusContract } from '../schemas/focus-contract.schema';
import { InterventionLog } from '../schemas/intervention-log.schema';
import { GuardianConfigService } from './guardian-config.service';
import { InterventionEngineService } from './intervention-engine.service';
import { MonitoringPrivacyService } from './monitoring-privacy.service';

export interface FocusContractView {
  id: string;
  state: ContractState;
  startsAt: string;
  endsAt: string;
  endedAt: string | null;
  endReason: string | null;
  categories: DopamineCategoryId[];
  appAction: ContractAppAction;
  waitMinutes: number;
  weeklyExitLimit: number;
  /** Pedido de saída em andamento. */
  exit: { readyAt: string; expiresAt: string } | null;
  breaches: Array<{ kind: BreachKind; label: string; at: string }>;
  /** Quantas vezes a pessoa escolheu "deixar passar". */
  passes: number;
  /** XP que ele rendeu; `null` enquanto não foi acertado. */
  bonusXp: number | null;
}

export interface FocusContractsView {
  /** O que vale agora e os agendados, do mais próximo ao mais distante. */
  open: FocusContractView[];
  recent: FocusContractView[];
  /** Saídas antecipadas dos últimos 7 dias. */
  exitsUsed: number;
  exitPhrase: string;
  stakes: ContractStakes;
  fixedAllowlist: readonly FixedAllowlistGroup[];
}

const MAX_RECENT = 5;
const MAX_BREACHES = 50;
/** Espera depois do fim: uma quebra ou um "deixar passar" do computador pode chegar atrasado. */
const SETTLE_AFTER_MS = 10 * 60_000;
const SETTLE_WITHIN_MS = 7 * 24 * 60 * 60_000;

/**
 * Contratos de foco (Fase 13, itens 12, 14 e 16 a 18). Nada aqui liga um contrato sozinho. O que ele muda no jogo está
 * em `ContractRewardsService`.
 */
@Injectable()
export class FocusContractService {
  private readonly logger = new Logger(FocusContractService.name);

  constructor(
    @InjectModel(FocusContract.name) private readonly model: Model<FocusContract>,
    @InjectModel(InterventionLog.name) private readonly logs: Model<InterventionLog>,
    private readonly interventions: InterventionEngineService,
    private readonly settings: SettingsService,
    private readonly config: GuardianConfigService,
    private readonly privacy: MonitoringPrivacyService,
    private readonly rewards: ContractRewardsService,
  ) {}

  async overview(userId: string, now: Date = new Date()): Promise<FocusContractsView> {
    const owner = String(userId);
    await this.settleKept(owner, now);
    const [open, recent, exitsUsed, stakes] = await Promise.all([
      this.model.find(this.openAt(owner, now)).sort({ startsAt: 1 }).lean().exec(),
      this.model
        .find({ userId: owner, $or: [{ outcome: { $ne: null } }, { endsAt: { $lte: now } }] })
        .sort({ endsAt: -1 })
        .limit(MAX_RECENT)
        .lean()
        .exec(),
      this.exitsUsed(owner, now),
      this.rewards.stakes(owner, now),
    ]);
    const passes = await this.passesOf([...open, ...recent].map((c) => String(c._id)));
    const view = (c: unknown) => this.toView(c as FocusContract, passes, now);
    return {
      open: open.map(view),
      recent: recent.map(view),
      exitsUsed,
      exitPhrase: EXIT_PHRASE,
      stakes,
      fixedAllowlist: FIXED_ALLOWLIST,
    };
  }

  /** Há um contrato valendo neste momento? A salvaguarda de bem-estar pergunta isto (item 19). */
  async isActive(userId: string, now: Date = new Date()): Promise<boolean> {
    const found = await this.model.exists({
      ...this.openAt(String(userId), now),
      startsAt: { $lte: now },
    });
    return Boolean(found);
  }

  /** O contrato que vale agora ou o próximo: assim o cliente começa na hora mesmo sem rede. */
  async forGuardian(userId: string, now: Date = new Date()): Promise<ContractSyncView | null> {
    await this.settleKept(String(userId), now);
    const found = await this.model
      .findOne(this.openAt(String(userId), now))
      .sort({ startsAt: 1 })
      .lean()
      .exec();
    if (!found) return null;
    if (!found.guardianSeenAt && found.startsAt <= now) {
      await this.model.updateOne({ _id: found._id }, { $set: { guardianSeenAt: now } }).exec();
    }
    return {
      id: String(found._id),
      startsAt: found.startsAt.getTime(),
      endsAt: found.endsAt.getTime(),
      categories: found.categories,
      appAction: found.appAction ?? DEFAULT_CONTRACT_APP_ACTION,
    };
  }

  /**
   * As listas do contrato que vale agora, ou `null`. Quem for mudar uma lista chama isto antes: a mudança fica salva,
   * mas só vale quando o contrato acabar.
   */
  async frozenLists(userId: string, now: Date = new Date()): Promise<FrozenLists | null> {
    const contract = await this.model
      .findOne({ ...this.openAt(String(userId), now), startsAt: { $lte: now } })
      .lean()
      .exec();
    if (!contract) return null;
    if (contract.frozen) return contract.frozen;
    const [{ categories }, ignored] = await Promise.all([
      this.config.get(userId),
      this.privacy.listIgnoredByGuardian(userId),
    ]);
    const frozen: FrozenLists = {
      categories: categories
        .filter(({ id }) => contract.categories.includes(id))
        .map((category) => ({ ...category, enabled: true })),
      ignored,
    };
    // `frozen: null` no filtro: se dois pedidos chegarem juntos, vale o primeiro
    const saved = await this.model
      .findOneAndUpdate({ _id: contract._id, frozen: null }, { $set: { frozen } })
      .lean()
      .exec();
    return saved ? frozen : this.frozenLists(userId, now);
  }

  async create(
    userId: string,
    dto: CreateFocusContractDto,
    now: Date = new Date(),
  ): Promise<FocusContractsView> {
    const owner = String(userId);
    const asked = new Date(dto.startsAt).getTime();
    const endsAt = new Date(dto.endsAt).getTime();
    if (asked < now.getTime() - START_TOLERANCE_MS) {
      throw new BadRequestException('O contrato não pode começar no passado.');
    }
    if (asked > now.getTime() + MAX_AHEAD_MS) {
      throw new BadRequestException('Dá para agendar com até 14 dias de antecedência.');
    }
    if (endsAt - asked < MIN_CONTRACT_MS) {
      throw new BadRequestException('O contrato precisa durar pelo menos 15 minutos.');
    }
    if (endsAt - asked > MAX_CONTRACT_MS) {
      throw new BadRequestException('O contrato pode durar no máximo 24 horas.');
    }
    const settings = await this.settings.getSettings(userId);
    if (!settings.monitoringEnabled || settings.monitoringPaused) {
      throw new BadRequestException('Ligue o monitoramento antes de fazer um contrato.');
    }
    const startsAt = new Date(Math.max(asked, now.getTime()));
    const clash = await this.model.exists({
      userId: owner,
      outcome: null,
      startsAt: { $lt: new Date(endsAt) },
      endsAt: { $gt: startsAt },
    });
    if (clash) throw new BadRequestException('Já existe um contrato nesse horário.');

    await this.model.create({
      userId: owner,
      startsAt,
      endsAt: new Date(endsAt),
      categories: dto.categories,
      appAction: dto.appAction ?? DEFAULT_CONTRACT_APP_ACTION,
      waitMinutes: dto.waitMinutes,
      weeklyExitLimit: dto.weeklyExitLimit,
    });
    await this.frozenLists(userId, now);
    return this.overview(userId, now);
  }

  /** Antes de começar, desistir é livre. */
  async cancel(userId: string, id: string, now: Date = new Date()): Promise<FocusContractsView> {
    const contract = await this.find(userId, id);
    if (contractState(contract, now) !== 'scheduled') {
      throw new BadRequestException('Só dá para cancelar um contrato que ainda não começou.');
    }
    await this.end(contract, 'cancelled', now, null);
    return this.overview(userId, now);
  }

  /** Começa a espera. Um pedido que ainda vale não recomeça a contagem. */
  async requestExit(userId: string, id: string, now: Date = new Date()): Promise<FocusContractsView> {
    const contract = await this.activeOne(userId, id, now);
    await this.assertExitsLeft(contract, now);
    if (!exitWindow(contract, now)) {
      await this.model.updateOne({ _id: contract._id }, { $set: { exitRequestedAt: now } }).exec();
    }
    return this.overview(userId, now);
  }

  async withdrawExit(userId: string, id: string, now: Date = new Date()): Promise<FocusContractsView> {
    const contract = await this.activeOne(userId, id, now);
    await this.model.updateOne({ _id: contract._id }, { $set: { exitRequestedAt: null } }).exec();
    return this.overview(userId, now);
  }

  async confirmExit(
    userId: string,
    id: string,
    phrase: string,
    now: Date = new Date(),
  ): Promise<FocusContractsView> {
    const contract = await this.activeOne(userId, id, now);
    await this.assertExitsLeft(contract, now);
    const window = exitWindow(contract, now);
    if (!window) throw new BadRequestException('Peça para sair primeiro.');
    if (now < window.readyAt) throw new BadRequestException('A espera ainda não acabou.');
    if (!isExitPhrase(phrase)) throw new BadRequestException('A frase não confere.');
    if (await this.end(contract, 'left-early', now, null)) {
      await this.rewards.leftEarly(contract.userId, now);
      await this.log(contract, {
        eventId: `saida-${String(contract._id)}`,
        title: 'Contrato de foco: saída antecipada',
        message: 'Você pediu, esperou e saiu.',
        at: now,
      });
    }
    return this.overview(userId, now);
  }

  /** Encerra na hora, sem espera nem limite. O motivo é opcional. */
  async emergency(
    userId: string,
    id: string,
    reason: string | undefined,
    now: Date = new Date(),
  ): Promise<FocusContractsView> {
    await this.endByEmergency(await this.activeOne(userId, id, now), reason, now);
    return this.overview(userId, now);
  }

  /** Quebra ou emergência vinda do computador, talvez atrasada. O que é de fora do contrato não conta. */
  async recordEvent(
    userId: string,
    dto: ContractEventDto,
    now: Date = new Date(),
  ): Promise<{ recorded: boolean }> {
    const contract = await this.find(userId, dto.contractId);
    const at = new Date(dto.occurredAt);
    if (at > (contract.endedAt ?? contract.endsAt)) return { recorded: false };
    if (dto.kind === 'emergency') {
      // o relógio do computador pode estar errado, e a emergência precisa valer assim mesmo
      const ended = new Date(
        Math.max(contract.startsAt.getTime(), Math.min(at.getTime(), now.getTime())),
      );
      return { recorded: await this.endByEmergency(contract, dto.reason, ended) };
    }
    if (at < contract.startsAt) return { recorded: false };
    const saved = await this.model
      .updateOne(
        {
          _id: contract._id,
          'breaches.clientEventId': { $ne: dto.clientEventId },
          [`breaches.${MAX_BREACHES - 1}`]: { $exists: false },
        },
        { $push: { breaches: { kind: dto.kind, at, clientEventId: dto.clientEventId } } },
      )
      .exec();
    if (!saved.modifiedCount) return { recorded: false };
    await this.log(contract, {
      eventId: dto.clientEventId,
      title: 'Contrato de foco: quebra registrada',
      message: `${BREACH_LABELS[dto.kind]}.`,
      at,
    });
    return { recorded: true };
  }

  /** A escolha na tela que cobre uma fonte durante o contrato. */
  async recordChoice(userId: string, dto: GuardianChoiceDto, now: Date = new Date()) {
    const chosen = new Date(dto.occurredAt);
    const occurredAt = chosen > now ? now : chosen;
    const contract = await this.model
      .findOne({
        userId: String(userId),
        outcome: { $ne: 'cancelled' },
        startsAt: { $lte: occurredAt },
        endsAt: { $gte: occurredAt },
      })
      .sort({ startsAt: -1 })
      .lean()
      .exec();
    return this.interventions.recordGuardianChoice({
      userId,
      clientEventId: dto.clientEventId,
      ruleId: null,
      contractId: contract ? String(contract._id) : null,
      title: 'Contrato de foco',
      message: dto.category ? `Fonte: ${DOPAMINE_CATEGORY_LABELS[dto.category]}` : 'Fonte da lista',
      actionType: 'hard-block',
      choice: dto.choice,
      occurredAt,
      dopamineCategory: dto.category ?? null,
    });
  }

  /**
   * Paga os contratos cumpridos que ainda não foram acertados. Quebra ou "deixar passar" fica sem bônus, e o que foi pago
   * não é tirado depois. Um erro aqui não pode derrubar a sincronização do Guardião.
   */
  private async settleKept(owner: string, now: Date): Promise<void> {
    try {
      const kept = await this.model
        .find({
          userId: owner,
          outcome: null,
          bonusXp: null,
          guardianSeenAt: { $ne: null },
          breaches: { $size: 0 },
          endsAt: {
            $lte: new Date(now.getTime() - SETTLE_AFTER_MS),
            $gt: new Date(now.getTime() - SETTLE_WITHIN_MS),
          },
        })
        .sort({ endsAt: 1 })
        .lean()
        .exec();
      const passes = await this.passesOf(kept.map((c) => String(c._id)));
      for (const contract of kept) {
        const id = String(contract._id);
        const bonusXp = passes.get(id) ? 0 : await this.rewards.payKept(owner, { ...contract, id });
        // só o primeiro acerto grava: dois pedidos juntos não trocam o valor pago por 0
        await this.model
          .updateOne({ _id: contract._id, ...(bonusXp ? {} : { bonusXp: null }) }, { $set: { bonusXp } })
          .exec();
      }
    } catch (error) {
      this.logger.warn(`Não consegui acertar os contratos cumpridos: ${(error as Error).message}`);
    }
  }

  private openAt(owner: string, now: Date) {
    return { userId: owner, outcome: null, endsAt: { $gt: now } };
  }

  private async find(userId: string, id: string): Promise<FocusContract> {
    const found = isValidObjectId(id)
      ? await this.model
          .findOne({ _id: String(id), userId: String(userId) })
          .lean()
          .exec()
      : null;
    if (!found) throw new NotFoundException('Contrato não encontrado.');
    return found;
  }

  private async activeOne(userId: string, id: string, now: Date): Promise<FocusContract> {
    const contract = await this.find(userId, id);
    if (contractState(contract, now) !== 'active') {
      throw new BadRequestException('Este contrato não está valendo agora.');
    }
    return contract;
  }

  private exitsUsed(owner: string, now: Date): Promise<number> {
    return this.model
      .countDocuments({
        userId: owner,
        outcome: 'left-early',
        endedAt: { $gt: new Date(now.getTime() - EXIT_WEEK_MS) },
      })
      .exec();
  }

  private async assertExitsLeft(contract: FocusContract, now: Date): Promise<void> {
    if ((await this.exitsUsed(contract.userId, now)) < contract.weeklyExitLimit) return;
    throw new BadRequestException(
      'Não há mais saídas antecipadas nesta semana. O botão de emergência continua valendo.',
    );
  }

  /** `false` se ele já tinha terminado de outro jeito. */
  private async end(
    contract: FocusContract,
    outcome: ContractOutcome,
    endedAt: Date,
    endReason: string | null,
  ): Promise<boolean> {
    const saved = await this.model
      .updateOne({ _id: contract._id, outcome: null }, { $set: { outcome, endedAt, endReason } })
      .exec();
    return saved.modifiedCount > 0;
  }

  private async endByEmergency(
    contract: FocusContract,
    reason: string | undefined,
    at: Date,
  ): Promise<boolean> {
    const why = reason?.trim() || null;
    const ended = await this.end(contract, 'emergency', at, why);
    if (ended) {
      await this.log(contract, {
        eventId: `emergencia-${String(contract._id)}`,
        title: 'Contrato de foco: emergência',
        message: why ?? 'Sem motivo informado.',
        at,
      });
    }
    return ended;
  }

  private log(
    contract: FocusContract,
    event: { eventId: string; title: string; message: string; at: Date },
  ) {
    return this.interventions.recordContractEvent({
      userId: contract.userId,
      contractId: String(contract._id),
      clientEventId: event.eventId,
      title: event.title,
      message: event.message,
      occurredAt: event.at,
    });
  }

  private async passesOf(ids: string[]): Promise<Map<string, number>> {
    if (!ids.length) return new Map();
    const rows = await this.logs.aggregate<{ _id: string; total: number }>([
      { $match: { contractId: { $in: ids }, status: 'bypassed' } },
      { $group: { _id: '$contractId', total: { $sum: 1 } } },
    ]);
    return new Map(rows.map((row) => [row._id, row.total]));
  }

  private toView(contract: FocusContract, passes: Map<string, number>, now: Date): FocusContractView {
    const id = String(contract._id);
    const state = contractState(contract, now);
    const exit = state === 'active' ? exitWindow(contract, now) : null;
    return {
      id,
      state,
      startsAt: contract.startsAt.toISOString(),
      endsAt: contract.endsAt.toISOString(),
      endedAt: contract.endedAt?.toISOString() ?? null,
      endReason: contract.endReason ?? null,
      categories: contract.categories,
      appAction: contract.appAction ?? DEFAULT_CONTRACT_APP_ACTION,
      waitMinutes: contract.waitMinutes,
      weeklyExitLimit: contract.weeklyExitLimit,
      exit: exit && { readyAt: exit.readyAt.toISOString(), expiresAt: exit.expiresAt.toISOString() },
      breaches: contract.breaches.map(({ kind, at }) => ({
        kind,
        label: BREACH_LABELS[kind],
        at: new Date(at).toISOString(),
      })),
      passes: passes.get(id) ?? 0,
      bonusXp: contract.bonusXp ?? null,
    };
  }
}
