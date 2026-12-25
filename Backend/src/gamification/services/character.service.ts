import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { AbsenceCalendar } from '../../shared/absence/absence-calendar.service';
import { TaskRepository } from '../../tasks/repositories/task.repository';
import { VARIABLE_REWARD_TIERS_TUNING, isActiveTier, noiseStatus } from '../rules/bonus-rules.util';
import { SettingsService } from '../../settings/settings.service';
import { GameLedgerService } from './game-ledger.service';
import { HpService } from './hp.service';
import { ConsistencyService } from './consistency.service';
import { DurabilityService } from './durability.service';
import { EnergyReaderService } from './energy-reader.service';
import { DayEnergyService } from './day-energy.service';
import { VitalLogService } from './vital-log.service';
import { lightDayReason, type DayChoice, type Disposition } from '../rules/day-energy.util';
import type { SleepAnswer } from '../rules/durability-rules.util';
import { stressPeriod, type StoredStress } from '../rules/sanity-pressure.util';
import type { VitalOrigin } from '../rules/vitals';
import {
  DEFAULT_CHARACTER_CLASS,
  isCharacterClassId,
  resolveCharacterClass,
  type CharacterClassId,
} from '../rules/character-classes';
import { applySanityDelta, clampSanity } from '../rules/sanity-rules.util';
import {
  CharacterCheckedInEvent,
  CharacterEnergyReportedEvent,
  DomainEventBus,
  DomainEvents,
} from '../../shared/events';
import {
  LATE_ANSWER_DAYS,
  MOOD_LABELS,
  answeredAt,
  isMood,
  minutesUntilNextCheckIn,
  moodView,
  type StoredMood,
} from '../rules/check-in.util';
import {
  buildSnapshot,
  gameStatus,
  type CharacterSnapshot,
  type GameStatus,
} from '../rules/character-snapshot.util';
import { activeModifiers, type ModifierState } from '../rules/active-modifiers';
import type { ContractExit } from '../rules/contract-rules.util';
import { levelForXp } from '../rules/reward-rules.util';
import { localDayKey, normalizeTzOffset } from '../rules/game-days.util';
import type { RewardWeights } from '../rules/reward-rules.util';

import { DEFAULT_USER_ID } from '../../shared/user/default-user';
import type { GameSettings } from '../game-settings.types';

export type { GameSettings } from '../game-settings.types';

/** Usuário dos eventos que não trazem `userId`. É o usuário padrão do app (`shared/user`). */
export const DEFAULT_GAME_USER_ID = DEFAULT_USER_ID;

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
    private readonly hp: HpService,
    private readonly events: DomainEventBus,
    private readonly tasks: TaskRepository,
    private readonly consistency: ConsistencyService,
    private readonly durability: DurabilityService,
    private readonly energy: EnergyReaderService,
    private readonly vitals: VitalLogService,
    private readonly dayEnergy: DayEnergyService,
    private readonly absences: AbsenceCalendar,
  ) {}

  /** Estado que liga modificadores com janela (vitórias pequenas, Durabilidade e Classe). */
  async modifierState(userId: string, now: Date = new Date()): Promise<ModifierState> {
    const [state, settings] = await Promise.all([this.ledger.getState(userId), this.settingsOf(userId)]);
    const extra = state.extra ?? {};
    const smallWins = extra.smallWins as { until?: string } | undefined;
    const characterClass = isCharacterClassId(extra.classId) ? extra.classId : DEFAULT_CHARACTER_CLASS;
    const tz = normalizeTzOffset(state.tzOffsetMinutes);
    const today = localDayKey(now, tz);
    const skills = CharacterService.skillStateOf(extra);
    const vitals = {
      contractExit: extra.contractExit as ContractExit | undefined,
      sleptWell: (await this.durability.sleepOn(userId, today)) === 'good',
      sanity: clampSanity(extra.sanity),
    };
    if (settings.durabilityEnabled !== true) {
      return {
        smallWinsUntil: smallWins?.until ?? null,
        now,
        today,
        characterClass,
        ...skills,
        ...vitals,
      };
    }
    const durState = await this.durability.state(userId, settings, now);
    return {
      smallWinsUntil: smallWins?.until ?? null,
      now,
      durability: durState.value,
      durabilityBypassDay: durState.bypassToday ? today : null,
      today,
      characterClass,
      ...skills,
      ...vitals,
    };
  }

  /** Habilidades desbloqueadas e streak atual: o que os nós da Skill Tree precisam para valer. */
  private static skillStateOf(extra: Record<string, unknown>) {
    const streak = extra.streak as { current?: number } | undefined;
    return {
      unlockedSkillIds: Array.isArray(extra.unlockedSkillIds)
        ? (extra.unlockedSkillIds as string[])
        : [],
      currentStreakDays: Number(streak?.current ?? 0),
    };
  }

  /** Marca se há um combate em andamento (trava a troca de classe). */
  async setCombatActive(userId: string, active: boolean): Promise<void> {
    await this.ledger.setExtra(userId, { combatActive: active });
  }

  /**
   * Perda de Sanidade (respeita ausência, Modo Gentil e penalidades). Devolve quanto saiu de fato: 0 se a mesma causa já cobrou.
   */
  async drainSanity(userId: string, amount: number, origin: VitalOrigin): Promise<number> {
    const [state, settings] = await Promise.all([this.ledger.getState(userId), this.settingsOf(userId)]);
    if (gameStatus(settings) !== 'active') return 0;
    const today = localDayKey(new Date(), normalizeTzOffset(state.tzOffsetMinutes));
    if ((await this.absences.away(userId)).has(today)) return 0;
    const current = clampSanity(state.extra?.sanity);
    const next = applySanityDelta(current, -Math.abs(amount), {
      penaltiesEnabled: settings.penaltiesEnabled,
      gentleMode: settings.gentleMode,
    });
    return Math.abs(await this.changeSanity(userId, current, next, origin));
  }

  /** Recuperação de Sanidade após sessões de foco e missões concluídas. */
  async restoreSanity(userId: string, amount: number, origin: VitalOrigin): Promise<number> {
    const [state, settings] = await Promise.all([this.ledger.getState(userId), this.settingsOf(userId)]);
    if (gameStatus(settings) !== 'active') return 0;
    const current = clampSanity(state.extra?.sanity);
    const next = applySanityDelta(current, Math.abs(amount), {
      penaltiesEnabled: settings.penaltiesEnabled,
      gentleMode: settings.gentleMode,
    });
    return this.changeSanity(userId, current, next, origin);
  }

  /** Registra a origem antes de gravar: causa repetida não mexe de novo. Devolve quanto mudou. */
  private async changeSanity(
    userId: string,
    current: number,
    next: number,
    origin: VitalOrigin,
  ): Promise<number> {
    const delta = next - current;
    if (!delta) return 0;
    const change = { userId, vital: 'sanity', delta, value: next, ...origin } as const;
    const fresh = await this.vitals.record(change);
    if (!fresh) return 0;
    await this.ledger.setExtra(userId, { sanity: next });
    this.vitals.announce(change);
    return delta;
  }

  /** O check-in de estresse do período atual, ou `null` se ainda dá para responder. */
  private stressView(stored: StoredStress | undefined, now: Date, tz: number) {
    const { key, nextHour } = stressPeriod(now, tz);
    return stored?.period === key ? { level: stored.level, nextHour } : null;
  }

  /** Uma tarefa profunda aberta para sugerir quando o dia vira ruído (difícil ou de vários pomodoros). */
  async deepQuestSuggestion(): Promise<{ id: string; name: string } | null> {
    const rows = (await this.tasks.find(
      { challenging: { difficult: 3, pomodorosPlanned: 2 } },
      {
        sort: [
          ['priority', -1],
          ['deadline', 1],
          ['id', 1],
        ],
        limit: 10,
      },
    )) as unknown as Array<Record<string, unknown>>;
    const pick = rows.find(
      (t) => !(t.recurringRule && t.isRecurringInstance === false && !t.parentRecurringId),
    );
    return pick
      ? {
          id: (pick._id as { toString(): string }).toString(),
          name: typeof pick.name === 'string' ? pick.name : '',
        }
      : null;
  }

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

  /**
   * Snapshot do personagem. Antes de montar, guarda o fuso do cliente (se veio) e acerta o HP dos dias fechados.
   */
  async snapshot(
    userId: string,
    options: SnapshotOptions = {},
    now: Date = new Date(),
  ): Promise<CharacterSnapshot> {
    const [settings, current] = await Promise.all([
      this.settingsOf(userId),
      this.ledger.getState(userId),
    ]);
    if (options.tzOffsetMinutes !== undefined) {
      const tz = normalizeTzOffset(options.tzOffsetMinutes);
      if (tz !== current.tzOffsetMinutes) {
        current.tzOffsetMinutes = tz;
        await current.save();
      }
    }
    // HP e streak se acertam juntos: cada um grava o próprio tipo de lançamento e o próprio campo de `extra`, e o
    // razão já enfileira as gravações por usuário
    const [, streak] = await Promise.all([
      this.hp.settle(userId, settings, now, current),
      this.consistency.settleStreak(userId, settings, now, current),
    ]);
    // das missões só interessam o fuso e as vitórias pequenas, que o acerto não toca: o estado já lido serve
    const missions = await this.consistency.evaluateMissions(userId, settings, now, current);
    const leveled = await this.ledger.getState(userId);
    // as conquistas só mexem em XP e na lista delas; o resto do grupo só lê, e nada do que lê depende disso
    const [achievements, smallWins, lootItems, lootDrops, durability, energyReading, dayEnergy] =
      await Promise.all([
        this.consistency.evaluateAchievements(
          userId,
          settings,
          { level: levelForXp(leveled.xp), streakBest: streak.best },
          now,
          leveled,
        ),
        this.consistency.smallWins(userId, settings, now, leveled),
        this.ledger.lootItemIds(userId),
        this.ledger.lootDrops(userId),
        this.durability.state(userId, settings, now, leveled),
        this.energy.read(userId, now, leveled),
        this.dayEnergy.view(userId, settings, now, leveled),
      ]);
    const state = await this.ledger.getState(userId);
    const tz = normalizeTzOffset(state.tzOffsetMinutes);
    const extra = state.extra ?? {};
    const today = localDayKey(now, tz);
    const tier = settings.variableRewardsTier;

    const smallWinsUntil = (extra.smallWins as { until?: string } | undefined)?.until ?? null;
    const characterClassId: CharacterClassId = isCharacterClassId(extra.classId)
      ? extra.classId
      : DEFAULT_CHARACTER_CLASS;
    const cls = resolveCharacterClass(characterClassId);
    const sanity = clampSanity(extra.sanity);
    // aviso de ruído (opt-in): só conta as triviais de hoje quando o usuário ligou o aviso
    let noise: Record<string, unknown> | null = null;
    if (settings.noiseWarnings === true) {
      const status = noiseStatus(
        await this.ledger.count(userId, {
          dayKey: today,
          kind: 'task-completed',
          'meta.trivial': true,
        }),
      );
      // num dia que pede missões leves, o aviso empurraria uma missão profunda
      const warning = status.warning && !lightDayReason(dayEnergy, sanity) && !durability.holdsHeavy;
      noise = { ...status, warning, suggestion: warning ? await this.deepQuestSuggestion() : null };
    }
    const canSwitchToday = extra.combatActive !== true && extra.classChangedDay !== today;
    const activeIds = activeModifiers(settings, {
      smallWinsUntil,
      contractExit: extra.contractExit as ContractExit | undefined,
      now,
      durability: durability.value,
      durabilityBypassDay: durability.bypassToday ? today : null,
      today,
      characterClass: characterClassId,
      ...CharacterService.skillStateOf(extra),
      sleptWell: dayEnergy.sleep === 'good',
      sanity,
    }).map((m) => m.id);

    return buildSnapshot(userId, state, settings, {
      mood: moodView(extra.mood as Partial<StoredMood> | undefined, now, tz),
      // o mesmo que `modifierState`, sem ler o estado de novo
      modifiers: activeIds,
      buffs: activeIds,
      energy: energyReading.level,
      sanity,
      retreatAt: typeof extra.lastRetreatAt === 'string' ? extra.lastRetreatAt : null,
      class: {
        id: cls.id,
        name: cls.name,
        title: cls.title,
        description: cls.description,
        canSwitchToday,
        energyFallback: energyReading.fallback,
        energySpent: energyReading.spent,
        energySource: energyReading.source,
      },
      streak,
      missions,
      achievements,
      smallWins,
      durability,
      dayEnergy,
      stress: this.stressView(extra.stress as StoredStress | undefined, now, tz),
      // transparência (item 18): o snapshot sempre diz se a sorte está ligada e em que faixa
      variableRewards: isActiveTier(tier)
        ? {
            tier,
            label: VARIABLE_REWARD_TIERS_TUNING[tier].label,
            chance: VARIABLE_REWARD_TIERS_TUNING[tier].chance,
            bonus: VARIABLE_REWARD_TIERS_TUNING[tier].bonus,
          }
        : null,
      noise,
      lastReward: extra.lastReward ?? null,
      // butim das missões difíceis: os itens ganhos e os últimos prêmios (o cliente anuncia os que ainda não viu)
      lootItems,
      lootDrops,
    });
  }

  /**
   * Check-in manual (item 2): produtivo, neutro ou distração. No máximo um por hora. Não rende XP (não é para ser
   * "farmado"); fica no razão como histórico e muda o estado do personagem.
   */
  async checkIn(
    userId: string,
    mood: unknown,
    now: Date = new Date(),
    late?: string,
  ): Promise<CharacterSnapshot> {
    if (!isMood(mood))
      throw new BadRequestException('Estado inválido: use produtivo, neutro ou distração.');
    const settings = await this.settingsOf(userId);
    if (gameStatus(settings) === 'disabled') {
      throw new BadRequestException('A gamificação está desligada.');
    }
    const state = await this.ledger.getState(userId);
    const extra = state.extra ?? {};
    const last = (extra.mood as Partial<StoredMood> | undefined)?.at ?? null;
    const when = this.answerTime(late, now);
    if (late && last) {
      // o mesmo envio repetido, ou outro aparelho já respondeu nessa hora: não há o que corrigir
      const [first, second] = [new Date(last), when].sort((a, b) => a.getTime() - b.getTime());
      if (minutesUntilNextCheckIn(first, second) > 0) return this.snapshot(userId, {}, now);
    }
    const wait = late ? 0 : minutesUntilNextCheckIn(last, now);
    if (wait > 0) {
      throw new HttpException(
        `Você já marcou há pouco. Dá para marcar de novo em ${wait} min.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const tz = normalizeTzOffset(state.tzOffsetMinutes);
    const at = when.toISOString();
    await this.ledger.record({
      userId,
      kind: 'check-in',
      deltas: {},
      idempotencyKey: `check-in:${userId}:${at.slice(0, 16)}`,
      dayKey: localDayKey(when, tz),
      occurredAt: when,
      source: { event: 'character.checked_in' },
      explanation: [`Check-in: ${MOOD_LABELS[mood]}`],
      meta: { mood },
    });
    // uma resposta antiga entra no histórico, mas não passa por cima da mais nova
    if (!last || when.getTime() > new Date(last).getTime()) {
      await this.ledger.setExtra(userId, { mood: { value: mood, at } });
    }
    this.events.publish(
      DomainEvents.CharacterCheckedIn,
      new CharacterCheckedInEvent(userId, mood, when),
    );
    return this.snapshot(userId, {}, now);
  }

  /** Troca a classe metodológica (até 1× por dia local e fora de combate ativo). */
  async switchClass(
    userId: string,
    classId: unknown,
    now: Date = new Date(),
  ): Promise<CharacterSnapshot> {
    if (!isCharacterClassId(classId)) {
      throw new BadRequestException('Classe inválida.');
    }
    const state = await this.ledger.getState(userId);
    const extra = state.extra ?? {};
    if (extra.combatActive === true) {
      throw new ConflictException('Não é possível trocar de classe durante um combate ativo.');
    }
    const currentId: CharacterClassId = isCharacterClassId(extra.classId)
      ? extra.classId
      : DEFAULT_CHARACTER_CLASS;
    if (currentId === classId) return this.snapshot(userId, {}, now);

    const tz = normalizeTzOffset(state.tzOffsetMinutes);
    const today = localDayKey(now, tz);
    if (extra.classChangedDay === today) {
      throw new BadRequestException('Você já trocou de classe hoje. Tente novamente amanhã.');
    }
    await this.ledger.setExtra(userId, { classId, classChangedDay: today });
    return this.snapshot(userId, {}, now);
  }

  /** Registra nível discreto manual de energia (0–100) pela porta `EnergyReader`. */
  async setManualEnergy(
    userId: string,
    level: unknown,
    now: Date = new Date(),
  ): Promise<CharacterSnapshot> {
    const n = Number(level);
    if (!Number.isFinite(n) || n < 0 || n > 100) {
      throw new BadRequestException('Energia deve estar entre 0 e 100.');
    }
    await this.dayEnergy.fromSlider(userId, n, now);
    await this.energy.recordManual(userId, n, now);
    this.reportEnergy(userId, n);
    return this.snapshot(userId, {}, now);
  }

  /** Avisa as regras de "energia baixa". */
  private reportEnergy(userId: string, level: number): void {
    this.events.publish(
      DomainEvents.CharacterEnergyReported,
      new CharacterEnergyReportedEvent(userId, level),
    );
  }

  private answerTime(late: string | undefined, now: Date): Date {
    const when = late ? answeredAt(late, now) : now;
    if (!when) throw new BadRequestException(`Esta resposta tem mais de ${LATE_ANSWER_DAYS} dias.`);
    return when;
  }

  /** Check-in da manhã (sono e disposição): calcula a Energia do dia. Sem `sleep`, vale o toque da Durabilidade. */
  async dayCheckIn(
    userId: string,
    input: { sleep?: SleepAnswer; disposition: Disposition },
    now: Date = new Date(),
    late?: string,
  ): Promise<CharacterSnapshot> {
    const settings = await this.settingsOf(userId);
    if (gameStatus(settings) === 'disabled') {
      throw new BadRequestException('A gamificação está desligada.');
    }
    const level = late
      ? await this.dayEnergy.lateCheckIn(userId, input, settings, this.answerTime(late, now), now)
      : await this.dayEnergy.checkIn(userId, input, settings, now);
    if (level !== null) this.reportEnergy(userId, level);
    return this.snapshot(userId, {}, now);
  }

  /** Aceita ou dispensa o modo do dia (Berserk e Survival), só por hoje. */
  async chooseDayMode(
    userId: string,
    choice: DayChoice,
    now: Date = new Date(),
  ): Promise<CharacterSnapshot> {
    await this.dayEnergy.choose(userId, choice, await this.settingsOf(userId), now);
    return this.snapshot(userId, {}, now);
  }
}
