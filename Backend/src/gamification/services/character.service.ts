import { Injectable } from '@nestjs/common';
import { SettingsService } from '../../settings/settings.service';
import { GameLedgerService } from './game-ledger.service';
import {
  buildSnapshot,
  gameStatus,
  type CharacterSnapshot,
  type GameStatus,
} from '../rules/character-snapshot.util';
import { activeModifiers } from '../rules/active-modifiers';
import { normalizeTzOffset } from '../rules/game-days.util';
import type { RewardWeights } from '../rules/reward-rules.util';

/** Usuário dos eventos que não trazem `userId` (tarefas são globais; espelha o `DEFAULT_USER_ID` do Frontend). */
export const DEFAULT_GAME_USER_ID = 'default-user';

/** Configurações que o jogo lê (o resto do documento passa junto, sem tipo). */
export interface GameSettings {
  gamificationEnabled?: boolean;
  gamificationPaused?: boolean;
  penaltiesEnabled?: boolean;
  gentleMode?: boolean;
  hpGraceHours?: number;
  hpLossPerDay?: number;
  variableRewardsTier?: string;
  streakFreezesPerMonth?: number;
  rewardWeightEffort?: number;
  rewardWeightFocus?: number;
  [key: string]: unknown;
}

export interface SnapshotOptions {
  /** `Date#getTimezoneOffset()` do cliente; guardado para as regras de dia local. */
  tzOffsetMinutes?: number;
}

/** O personagem visto de fora: estado do jogo, configurações que valem e o snapshot. */
@Injectable()
export class CharacterService {
  constructor(
    private readonly ledger: GameLedgerService,
    private readonly settings: SettingsService,
  ) {}

  /** Configurações do usuário como objeto simples. */
  async settingsOf(userId: string): Promise<GameSettings> {
    const doc = (await this.settings.getSettings(userId)) as unknown as {
      toObject?: () => GameSettings;
    } | null;
    if (doc && typeof doc.toObject === 'function') return doc.toObject();
    return (doc as GameSettings | null) ?? {};
  }

  async status(userId: string): Promise<GameStatus> {
    return gameStatus(await this.settingsOf(userId));
  }

  /** Pesos da recompensa vindos das configurações. */
  static weightsOf(settings: GameSettings): RewardWeights {
    return {
      effort: Number(settings?.rewardWeightEffort ?? 100),
      focus: Number(settings?.rewardWeightFocus ?? 100),
    };
  }

  /** Fuso guardado do usuário (0 até o cliente mandar o dele). */
  async tzOf(userId: string): Promise<number> {
    const state = await this.ledger.getState(userId);
    return normalizeTzOffset(state?.tzOffsetMinutes);
  }

  async snapshot(userId: string, options: SnapshotOptions = {}): Promise<CharacterSnapshot> {
    const settings = await this.settingsOf(userId);
    const state = await this.ledger.getState(userId);
    if (options.tzOffsetMinutes !== undefined) {
      const tz = normalizeTzOffset(options.tzOffsetMinutes);
      if (tz !== state.tzOffsetMinutes) {
        state.tzOffsetMinutes = tz;
        await state.save();
      }
    }
    return buildSnapshot(userId, state, settings, {
      modifiers: activeModifiers(settings).map((m) => m.id),
    });
  }
}
