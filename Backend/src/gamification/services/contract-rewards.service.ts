import { Injectable } from '@nestjs/common';
import { gameStatus } from '../rules/character-snapshot.util';
import {
  contractBonusXp,
  CONTRACT_TUNING,
  earlyExitActive,
  type ContractExit,
} from '../rules/contract-rules.util';
import { localDayKey } from '../rules/game-days.util';
import { CharacterService } from './character.service';
import { GameLedgerService } from './game-ledger.service';

/** O que os contratos de foco podem mudar no jogo com as configurações de agora. */
export interface ContractStakes {
  bonus: boolean;
  exitPenalty: boolean;
  /** Fim da penalidade que está valendo, ou `null`. */
  penaltyUntil: string | null;
}

/** Consequências dos contratos de foco no jogo (Fase 13, item 16; ADR-019). */
@Injectable()
export class ContractRewardsService {
  constructor(
    private readonly ledger: GameLedgerService,
    private readonly character: CharacterService,
  ) {}

  async stakes(userId: string, now: Date): Promise<ContractStakes> {
    const [settings, state] = await Promise.all([
      this.character.settingsOf(userId),
      this.ledger.getState(userId),
    ]);
    const bonus = gameStatus(settings) === 'active';
    const exitPenalty = bonus && settings.penaltiesEnabled !== false && !settings.gentleMode;
    const exit = state.extra?.contractExit as ContractExit | undefined;
    return {
      bonus,
      exitPenalty,
      penaltyUntil: exitPenalty && exit && earlyExitActive(exit, now) ? exit.until : null,
    };
  }

  /** Paga um contrato cumprido, uma vez por dia. Devolve o XP que entrou. */
  async payKept(
    userId: string,
    contract: { id: string; startsAt: Date; endsAt: Date },
  ): Promise<number> {
    const xp = contractBonusXp(contract.endsAt.getTime() - contract.startsAt.getTime());
    if (!xp || (await this.character.status(userId)) !== 'active') return 0;
    const dayKey = localDayKey(contract.endsAt, await this.character.tzOf(userId));
    const saved = await this.ledger.record({
      userId,
      kind: 'bonus',
      deltas: { xp },
      idempotencyKey: `contract-kept:${userId}:${dayKey}`,
      dayKey,
      occurredAt: contract.endsAt,
      source: { event: 'focus-contract.kept', refId: contract.id },
      explanation: [`Contrato de foco cumprido: +${xp} XP`],
    });
    return saved ? xp : 0;
  }

  /** Outra saída recomeça as 2 horas, sem somar. */
  async leftEarly(userId: string, at: Date): Promise<void> {
    if (!(await this.stakes(userId, at)).exitPenalty) return;
    const contractExit: ContractExit = {
      at: at.toISOString(),
      until: new Date(at.getTime() + CONTRACT_TUNING.earlyExitMs).toISOString(),
    };
    await this.ledger.setExtra(userId, { contractExit });
  }
}
