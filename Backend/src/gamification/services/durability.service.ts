import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { TaskRepository } from '../../tasks/repositories/task.repository';
import { DEFAULT_UPKEEP_PILLAR, TASK_PILLARS } from '../../tasks/domain/task.types';
import { AbsenceCalendar } from '../../shared/absence/absence-calendar.service';
import type { GameSettings } from '../game-settings.types';
import {
  DURABILITY_TUNING,
  durabilityOn,
  idleOrderDays,
  maintenanceStatus,
  type DurabilitySignalPoint,
  type Pillar,
  type PillarStatus,
  type SignalSource,
  type SleepAnswer,
} from '../rules/durability-rules.util';
import { measuredSleepAnswer, sleepAnswerOf } from '../rules/day-energy.util';
import { gameStatus } from '../rules/character-snapshot.util';
import { addDays, localDayKey, normalizeTzOffset } from '../rules/game-days.util';
import { withUnusedGap } from '../rules/unused-days.util';
import { DurabilitySignal } from '../schemas/durability-signal.schema';
import type { CharacterState } from '../schemas/character-state.schema';
import { GameLedgerService } from './game-ledger.service';

export interface DebtSuggestion {
  taskId: string | null;
  pillar: Pillar;
  title: string;
}

export interface DurabilityStateView {
  enabled: boolean;
  value: number;
  pillars: Record<Pillar, PillarStatus>;
  damaged: boolean;
  bypassToday: boolean;
  sleepAnsweredToday: boolean;
  debt: {
    weakestPillars: Pillar[];
    suggestions: DebtSuggestion[];
  } | null;
  /** A dívida está tirando as missões pesadas das sugestões de hoje? */
  holdsHeavy: boolean;
  noDataDays: number | null;
}

const FALLBACK_UPKEEP_SUGGESTIONS: Record<Pillar, string> = {
  sleep: 'Deitar 30 min mais cedo',
  food: 'Preparar uma refeição simples',
  order: 'Arrumar a mesa por 10 min',
};

const isRecurringTemplate = (task: Record<string, unknown>) =>
  Boolean(task.recurringRule) && task.isRecurringInstance === false && !task.parentRecurringId;

const normalizePillar = (pillar: unknown): Pillar =>
  TASK_PILLARS.includes(pillar as Pillar) ? (pillar as Pillar) : DEFAULT_UPKEEP_PILLAR;

@Injectable()
export class DurabilityService {
  constructor(
    @InjectModel(DurabilitySignal.name) private readonly signals: Model<DurabilitySignal>,
    private readonly ledger: GameLedgerService,
    private readonly tasks: TaskRepository,
    private readonly absences: AbsenceCalendar,
  ) {}

  private async dayKeyOf(userId: string, now: Date): Promise<string> {
    const state = await this.ledger.getState(userId);
    return localDayKey(now, normalizeTzOffset(state.tzOffsetMinutes));
  }

  /**
   * Registra um sinal diário de Durabilidade para um pilar.
   *
   * - `manual`: usa `$set` (a última resposta do dia prevalece, permitindo corrigir).
   * - `upkeep` / `health`: usa `$max` (repetir no mesmo dia não infla a nota).
   */
  async recordSignal(
    userId: string,
    pillar: Pillar,
    value: number,
    source: SignalSource,
    day?: string,
    now: Date = new Date(),
  ): Promise<void> {
    const cleanPillar = normalizePillar(pillar);
    const cleanValue = Math.min(100, Math.max(0, Math.round(Number(value) || 0)));
    const dayKey = day ?? (await this.dayKeyOf(userId, now));
    // Só texto no filtro: um objeto vindo da requisição não vira operador do Mongo.
    const filter = {
      userId: String(userId),
      pillar: String(cleanPillar) as Pillar,
      day: String(dayKey),
      source: String(source) as SignalSource,
    };
    const update =
      source === 'manual'
        ? { $set: { value: cleanValue }, $setOnInsert: filter }
        : { $max: { value: cleanValue }, $setOnInsert: filter };
    await this.signals.updateOne(filter, update, { upsert: true });
  }

  /** Só a noite que terminou hoje conta: o celular não reescreve dias passados. */
  async recordMeasuredSleep(
    userId: string,
    minutes: number,
    endedAt: Date,
    now: Date = new Date(),
  ): Promise<{ recorded: boolean }> {
    const today = await this.dayKeyOf(userId, now);
    if ((await this.dayKeyOf(userId, endedAt)) !== today) return { recorded: false };
    const value = DURABILITY_TUNING.sleep[measuredSleepAnswer(minutes)];
    await this.recordSignal(userId, 'sleep', value, 'health', today, now);
    return { recorded: true };
  }

  async measuredNights(userId: string): Promise<{ nights: number }> {
    const nights = await this.signals.countDocuments({ userId: String(userId), source: 'health' });
    return { nights };
  }

  /** Só o que veio do celular: o que a pessoa respondeu fica. */
  async dropMeasuredSleep(userId: string): Promise<{ removed: number }> {
    const { deletedCount } = await this.signals.deleteMany({ userId: String(userId), source: 'health' });
    return { removed: deletedCount };
  }

  /** Tira a resposta manual de um pilar naquele dia: ele volta a não ter esse dado. */
  async dropManualSignal(userId: string, pillar: Pillar, day: string): Promise<void> {
    await this.signals.deleteOne({
      userId: String(userId),
      pillar: normalizePillar(pillar),
      day: String(day),
      source: 'manual',
    });
  }

  /** Registra o sinal de conclusão de um Upkeep (80 no dia do pilar correspondente). */
  async recordUpkeep(
    userId: string,
    pillar: unknown = DEFAULT_UPKEEP_PILLAR,
    at: Date = new Date(),
  ): Promise<void> {
    await this.recordSignal(
      userId,
      normalizePillar(pillar),
      DURABILITY_TUNING.upkeepSignal,
      'upkeep',
      undefined,
      at,
    );
  }

  /** Perdão do passado ao ligar a Durabilidade: sinais anteriores a hoje ficam fora da conta. */
  async forgive(userId: string, now: Date = new Date()): Promise<void> {
    const today = await this.dayKeyOf(userId, now);
    await this.ledger.setExtra(userId, { durabilityForgivenFrom: today });
  }

  /** Concede bypass da penalidade de Durabilidade só para o dia local atual. */
  async bypassToday(userId: string, now: Date = new Date()): Promise<void> {
    const today = await this.dayKeyOf(userId, now);
    await this.ledger.setExtra(userId, { durabilityBypassDay: today });
  }

  /** "Mostrar mesmo assim": hoje as missões pesadas voltam às sugestões, mesmo com a dívida. */
  async showHeavyToday(userId: string, now: Date = new Date()): Promise<void> {
    const today = await this.dayKeyOf(userId, now);
    await this.ledger.setExtra(userId, { heavyShownDay: today });
  }

  /**
   * O dia a partir do qual a falta de Upkeep pesa na Ordem, ou `null` com a Durabilidade desligada ou o jogo em pausa.
   * Ligar ou voltar da pausa recomeça a contagem: o passado não é cobrado.
   */
  private async idleSince(
    userId: string,
    settings: GameSettings,
    today: string,
    stored: unknown,
  ): Promise<string | null> {
    // sem as configurações na mão não se sabe se está ligada: não mexe no que está guardado
    if (settings?.durabilityEnabled === undefined) return null;
    const active = settings.durabilityEnabled && gameStatus(settings) === 'active';
    if (active && typeof stored === 'string') return stored;
    const next = active ? today : null;
    if ((stored ?? null) !== next) await this.ledger.setExtra(userId, { orderIdleSince: next });
    return next;
  }

  /** Os sinais gravados e os dias sem Upkeep, de `first` até ontem. Hoje ainda dá tempo, então não conta. */
  private async withIdleOrder(
    userId: string,
    rows: DurabilitySignalPoint[],
    {
      since,
      first,
      today,
      lastVisitDay,
    }: Record<'first' | 'today', string> & {
      since: unknown;
      lastVisitDay: unknown;
    },
  ): Promise<DurabilitySignalPoint[]> {
    const yesterday = addDays(today, -1);
    if (typeof since !== 'string' || since >= yesterday) return rows;
    // o dia em que a conta começou já ia pela metade
    const start = addDays(since, 1);
    const absent = withUnusedGap(await this.absences.excused(userId), lastVisitDay, today);
    const idle = idleOrderDays(rows, start > first ? start : first, yesterday, (day) => absent.has(day));
    return [...rows, ...idle];
  }

  /** Estado completo da Durabilidade para o painel, o snapshot e o modificador de penalidade. */
  async state(
    userId: string,
    settings: GameSettings,
    now: Date = new Date(),
    known?: CharacterState,
  ): Promise<DurabilityStateView> {
    const ledgerState = known ?? (await this.ledger.getState(userId));
    const tz = normalizeTzOffset(ledgerState.tzOffsetMinutes);
    const today = localDayKey(now, tz);
    const extra = ledgerState.extra ?? {};
    const forgivenFrom =
      typeof extra.durabilityForgivenFrom === 'string' ? extra.durabilityForgivenFrom : null;
    const bypassToday = extra.durabilityBypassDay === today;

    // 9 dias cobrem a janela de 7 dias para hoje, ontem e anteontem (dívida de 3 dias).
    const since = addDays(today, -8);
    const rows = (await this.signals
      .find({ userId: String(userId), day: { $gte: since, $lte: today } })
      .lean()) as unknown as DurabilitySignalPoint[];

    const points = await this.withIdleOrder(userId, rows, {
      since: await this.idleSince(userId, settings, today, extra.orderIdleSince),
      first: since,
      today,
      lastVisitDay: extra.lastVisitDay,
    });

    const snap = durabilityOn(points, today, forgivenFrom);
    const maintenance = maintenanceStatus(points, today, forgivenFrom);
    const sleepAnsweredToday = rows.some(
      (r) =>
        r.pillar === 'sleep' &&
        r.day === today &&
        r.source === 'manual' &&
        (!forgivenFrom || r.day >= forgivenFrom),
    );

    let debt: DurabilityStateView['debt'] = null;
    if (maintenance.debt) {
      const suggestions = await this.debtSuggestions(maintenance.weakestPillars);
      debt = { weakestPillars: maintenance.weakestPillars, suggestions };
    }

    const enabled = settings?.durabilityEnabled === true;
    return {
      enabled,
      value: snap.value,
      pillars: snap.pillars,
      damaged: snap.damaged,
      bypassToday,
      sleepAnsweredToday,
      debt,
      holdsHeavy: enabled && debt !== null && extra.heavyShownDay !== today,
      noDataDays: maintenance.noDataDays,
    };
  }

  /** Como foi o sono num dia, ou `null` sem registro. A resposta da pessoa vence as outras origens. */
  async sleepOn(userId: string, day: string): Promise<SleepAnswer | null> {
    const rows = (await this.signals
      .find({ userId: String(userId), pillar: 'sleep', day: String(day) })
      .lean()) as unknown as DurabilitySignalPoint[];
    const row = rows.find((r) => r.source === 'manual') ?? rows.find((r) => r.source === 'health');
    return row ? sleepAnswerOf(row.value) : null;
  }

  /** Durabilidade no fim de cada dia pedido e os sinais desse período, do mais novo para o mais antigo. */
  async history(userId: string, days: readonly string[], now: Date = new Date()) {
    const state = await this.ledger.getState(userId);
    const extra = state.extra ?? {};
    const forgiven = extra.durabilityForgivenFrom;
    const forgivenFrom = typeof forgiven === 'string' ? forgiven : null;
    const [first, last] = [days[0], days[days.length - 1]];
    // o primeiro dia também precisa da sua própria janela de sinais
    const since = addDays(first, 1 - DURABILITY_TUNING.windowDays);
    const rows = (await this.signals
      .find({ userId: String(userId), day: { $gte: since, $lte: last } })
      .sort({ day: -1, updatedAt: -1 })
      .lean()) as unknown as DurabilitySignalPoint[];
    const points = await this.withIdleOrder(userId, rows, {
      since: extra.orderIdleSince,
      first: since,
      today: localDayKey(now, normalizeTzOffset(state.tzOffsetMinutes)),
      lastVisitDay: extra.lastVisitDay,
    });
    return {
      trend: days.map((day) => ({ day, value: durabilityOn(points, day, forgivenFrom).value })),
      recent: rows.filter((r) => r.day >= first && (!forgivenFrom || r.day >= forgivenFrom)),
    };
  }

  private async debtSuggestions(weakestPillars: Pillar[]): Promise<DebtSuggestion[]> {
    const rows = (await this.tasks.find(
      { kind: 'upkeep', concluded: false, done: false, shelved: false },
      {
        sort: [
          ['priority', -1],
          ['id', 1],
        ],
      },
    )) as unknown as Array<Record<string, unknown>>;

    const picked: DebtSuggestion[] = [];
    for (const task of rows) {
      if (picked.length >= 3) break;
      if (isRecurringTemplate(task)) continue;
      const pillar = normalizePillar(task.pillar);
      if (!weakestPillars.includes(pillar)) continue;
      const id = (task._id as { toString?: () => string } | undefined)?.toString?.() ?? null;
      picked.push({
        taskId: id,
        pillar,
        title: typeof task.name === 'string' ? task.name : FALLBACK_UPKEEP_SUGGESTIONS[pillar],
      });
    }

    for (const pillar of weakestPillars) {
      if (picked.length >= 3) break;
      if (picked.some((s) => s.pillar === pillar)) continue;
      picked.push({
        taskId: null,
        pillar,
        title: FALLBACK_UPKEEP_SUGGESTIONS[pillar],
      });
    }

    return picked.slice(0, 3);
  }
}
