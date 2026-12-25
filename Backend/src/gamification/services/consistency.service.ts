import { BadRequestException, Injectable } from '@nestjs/common';
import type { CharacterState } from '../schemas/character-state.schema';
import { AbsenceCalendar } from '../../shared/absence/absence-calendar.service';
import type { AbsentDays, DaySpan } from '../../shared/absence/absence.util';
import { GameLedgerService } from './game-ledger.service';
import type { GameSettings } from '../game-settings.types';
import { gameStatus } from '../rules/character-snapshot.util';
import {
  addDays,
  diffDays,
  localDayKey,
  monthOf,
  noonOf,
  normalizeTzOffset,
} from '../rules/game-days.util';
import { daysToSettle, MAX_SETTLE_DAYS } from '../rules/hp-rules.util';
import { DEEP_FOCUS_TUNING, weekStart } from '../rules/bonus-rules.util';
import { levelForXp } from '../rules/reward-rules.util';
import { smallWinsActive } from '../rules/active-modifiers';
import {
  ACHIEVEMENTS,
  DAILY_MISSIONS,
  MISSIONS_PER_DAY,
  MISSIONS_PER_WEEK,
  SMALL_WINS_MISSIONS,
  SMALL_WINS_TUNING,
  WEEKLY_MISSIONS,
  advanceStreak,
  criterionProgress,
  displayedStreak,
  isSmallWinsDuration,
  pickMissions,
  shouldOfferSmallWins,
  type DayOutcome,
  type Metric,
  type MissionDef,
  type StreakState,
} from '../rules/consistency-rules.util';

export interface DayRange {
  from?: string;
  to?: string;
}

export interface MetricContext {
  level?: number;
  streakBest?: number;
}

export interface MissionView {
  id: string;
  title: string;
  period: 'day' | 'week';
  current: number;
  target: number;
  done: boolean;
  xp: number;
  coins: number;
}

export interface AchievementView {
  id: string;
  name: string;
  description: string;
  unlocked: boolean;
  at: string | null;
  current: number;
  target: number;
}

export interface StreakView extends StreakState {
  /** Já houve ação hoje? (hoje conta, mas ainda não pode quebrar) */
  today: boolean;
  freezesPerMonth: number;
  freezesLeft: number;
}

export interface SmallWinsView {
  active: boolean;
  until: string | null;
  offered: boolean;
  durations: number[];
}

/** O período do modo vitórias pequenas, guardado em `extra.smallWins`. */
interface StoredSmallWins {
  until?: string | null;
  startedAt?: string;
  hours?: number;
  /** Quando a pessoa encerrou antes da hora. */
  endedAt?: string;
}

/** O modo vitórias pequenas valeu em algum momento deste dia local? */
function smallWinsCovered(stored: StoredSmallWins | undefined, day: string, tz: number): boolean {
  const end = stored?.until ?? stored?.endedAt;
  if (!stored?.startedAt || !end) return false;
  return localDayKey(new Date(stored.startedAt), tz) <= day && localDayKey(new Date(end), tz) >= day;
}

/** Até onde a sequência é refeita antes de uma ausência. */
const RESTORE_LOOKBACK_DAYS = 400;

/** Um foco completo é o pomodoro comum ou o Bloco Maker; o sprint é curto demais. */
const FULL_FOCUS_KINDS = ['focus', 'maker'];

/** Trabalho profundo pelos fatos do lançamento (as contas de `isDeepWork`): vale mesmo com o bônus em 0%. */
const DEEP_WORK_ENTRIES = [
  // lançamentos antigos que ganharam o bônus
  { modifiers: 'deep-focus' },
  { kind: 'task-completed', 'meta.pomodorosDid': { $gte: DEEP_FOCUS_TUNING.minPomodorosOnTask } },
  {
    kind: 'focus-session',
    'meta.sessionKind': { $in: FULL_FOCUS_KINDS },
    'meta.completed': true,
    'meta.minutes': { $gte: DEEP_FOCUS_TUNING.minFocusMinutes },
  },
];

/**
 * Consistência (Onda C): métricas por evidência, streak diário (fonte única) com congelamento automático, missões do
 * dia e da semana, conquistas e o modo vitórias pequenas. Acertos sob demanda, ao ler o snapshot (como o HP).
 */
@Injectable()
export class ConsistencyService {
  constructor(
    private readonly ledger: GameLedgerService,
    private readonly absences: AbsenceCalendar,
  ) {}

  // ---------------------------------------------------------------------------------------------- métricas

  private range(range: DayRange) {
    if (!range.from && !range.to) return {};
    return {
      dayKey: { ...(range.from ? { $gte: range.from } : {}), ...(range.to ? { $lte: range.to } : {}) },
    };
  }

  /** Mede uma métrica no período (ou no histórico inteiro); `level` e `streakBest` vêm do contexto. */
  async metric(
    userId: string,
    metric: Metric,
    range: DayRange = {},
    ctx: MetricContext = {},
  ): Promise<number> {
    const r = this.range(range);
    switch (metric) {
      case 'tasks':
        return this.ledger.count(userId, { ...r, kind: 'task-completed' });
      case 'hardTasks':
        return this.ledger.count(userId, {
          ...r,
          kind: 'task-completed',
          'meta.difficulty': { $gte: 3 },
        });
      case 'focus':
        return this.ledger.count(userId, {
          ...r,
          kind: 'focus-session',
          'meta.sessionKind': { $in: FULL_FOCUS_KINDS },
          'meta.completed': true,
        });
      case 'deepWork':
        return this.ledger.count(userId, { ...r, $or: DEEP_WORK_ENTRIES });
      case 'checkIns':
        return this.ledger.count(userId, { ...r, kind: 'check-in' });
      case 'activeDays':
        return (
          await this.ledger.distinctDays(userId, { ...r, ...(await this.ledger.actionFilter(userId)) })
        ).length;
      case 'hardTaskDays':
        return (
          await this.ledger.distinctDays(userId, {
            ...r,
            kind: 'task-completed',
            'meta.difficulty': { $gte: 3 },
          })
        ).length;
      case 'rewardsRedeemed':
        return this.ledger.count(userId, { ...r, kind: 'reward-redeemed' });
      case 'streakBest':
        return Number(ctx.streakBest ?? 0);
      case 'level':
        return Number(ctx.level ?? 1);
      default:
        return 0;
    }
  }

  // ---------------------------------------------------------------------------------------------- streak

  /** Esquece os dias até ontem sem quebrar nada (volta da pausa, religar o jogo). */
  async forgiveStreakUntilYesterday(userId: string, now: Date = new Date()): Promise<void> {
    const state = await this.ledger.getState(userId);
    const today = localDayKey(now, normalizeTzOffset(state.tzOffsetMinutes));
    await this.ledger.setExtra(userId, { streakSettledThrough: addDays(today, -1) });
  }

  /**
   * Acerta o streak nos dias fechados: ação soma; pausa, ausência e hábito pulado protegem; dia vazio gasta um
   * congelamento.
   */
  async settleStreak(
    userId: string,
    settings: GameSettings,
    now: Date = new Date(),
    known?: CharacterState,
  ): Promise<StreakView> {
    const state = known ?? (await this.ledger.getState(userId));
    const tz = normalizeTzOffset(state.tzOffsetMinutes);
    const today = localDayKey(now, tz);
    const extra = state.extra ?? {};
    let streak: StreakState = {
      current: Number((extra.streak as StreakState | undefined)?.current ?? 0),
      best: Number((extra.streak as StreakState | undefined)?.best ?? 0),
    };
    const settled = typeof extra.streakSettledThrough === 'string' ? extra.streakSettledThrough : null;
    const unlockedSkills = Array.isArray(extra.unlockedSkillIds)
      ? (extra.unlockedSkillIds as string[])
      : [];
    const extraFreeze = ['cons_extra_freeze', 'cons_deep_roots'].filter((id) =>
      unlockedSkills.includes(id),
    ).length;
    const perMonth = Math.max(0, Number(settings.streakFreezesPerMonth ?? 2)) + extraFreeze;
    const away = await this.absences.away(userId);

    if (!settled) {
      await this.ledger.setExtra(userId, { streak, streakSettledThrough: addDays(today, -1) });
    } else {
      // os dias de ausência não gastam a janela de acerto
      const window = MAX_SETTLE_DAYS + away.count(addDays(settled, 1), addDays(today, -1));
      const days = daysToSettle(settled, today, window);
      if (days.length) {
        const active = gameStatus(settings) === 'active';
        // ausência maior que a janela de acerto: o streak já tinha quebrado (a não ser pausado)
        const first = days[0];
        if (active && away.elapsed(settled, addDays(first, -1)) > 0) streak.current = 0;
        const last = days[days.length - 1];
        const [acted, skipped] = await Promise.all([
          this.ledger.actionDays(userId, first, last),
          this.ledger.distinctDays(userId, {
            kind: 'habit-skipped',
            dayKey: { $gte: first, $lte: last },
          }),
        ]);
        const actionDays = new Set(acted);
        const skipDays = new Set(skipped);
        for (const day of days) {
          let outcome: DayOutcome;
          // a ação sempre conta; a pausa só protege os dias vazios
          if (actionDays.has(day)) outcome = 'action';
          else if (!active) outcome = 'protected';
          else if (away.has(day) || skipDays.has(day)) outcome = 'protected';
          else if (
            streak.current > 0 &&
            (await this.freezesUsed(userId, monthOf(day), away)) < perMonth
          ) {
            await this.ledger.record({
              userId,
              kind: 'streak-freeze',
              deltas: {},
              idempotencyKey: `streak.freeze:${userId}:${day}`,
              dayKey: day,
              occurredAt: noonOf(day),
              source: { event: 'streak.settle' },
              explanation: ['Congelamento de streak: um dia sem ação não quebrou a sequência'],
              meta: { month: monthOf(day) },
            });
            outcome = 'frozen';
          } else outcome = 'missed';
          streak = advanceStreak(streak, outcome);
        }
        await this.ledger.setExtra(userId, { streak, streakSettledThrough: last });
      }
    }

    const [todayActions, usedThisMonth] = await Promise.all([
      this.ledger.actionDays(userId, today, today),
      this.freezesUsed(userId, monthOf(today), away),
    ]);
    const actionToday = todayActions.length > 0;
    const shown = displayedStreak(streak, actionToday);
    return {
      ...shown,
      today: actionToday,
      freezesPerMonth: perMonth,
      freezesLeft: Math.max(0, perMonth - usedThisMonth),
    };
  }

  /** O congelamento gasto num dia que virou ausência não conta. */
  private freezesUsed(userId: string, month: string, away: AbsentDays): Promise<number> {
    return this.ledger.count(userId, {
      kind: 'streak-freeze',
      'meta.month': month,
      dayKey: { $nin: away.list(`${month}-01`, `${month}-31`) },
    });
  }

  /**
   * Um período de ausência marcado depois: refaz a sequência de trás para a frente, sem contar aqueles dias. Nunca
   * diminui a que existe. Devolve a sequência recuperada, ou `null` se nada mudou.
   */
  async restoreStreak(userId: string, span: DaySpan): Promise<number | null> {
    const { extra = {} } = await this.ledger.getState(userId);
    const settled = extra.streakSettledThrough;
    if (typeof settled !== 'string' || settled < span.from) return null;
    const streak = { current: 0, best: 0, ...(extra.streak as Partial<StreakState> | undefined) };
    const first = addDays(span.from, -RESTORE_LOOKBACK_DAYS);
    const [away, acted, kept] = await Promise.all([
      this.absences.away(userId),
      this.ledger.actionDays(userId, first, settled),
      this.ledger.distinctDays(userId, {
        kind: { $in: ['habit-skipped', 'streak-freeze'] },
        dayKey: { $gte: first, $lte: settled },
      }),
    ]);
    const [actionDays, keptDays] = [new Set(acted), new Set(kept)];
    let current = 0;
    for (let day = settled; day >= first; day = addDays(day, -1)) {
      if (actionDays.has(day)) current += 1;
      else if (!away.has(day) && !keptDays.has(day)) break;
    }
    if (current <= streak.current) return null;
    await this.ledger.setExtra(userId, {
      streak: { current, best: Math.max(streak.best, current) },
    });
    return current;
  }

  // ---------------------------------------------------------------------------------------------- missões

  /** As missões do dia (ou as fáceis, no modo vitórias pequenas) e da semana. */
  missionsFor(userId: string, day: string, smallWins: boolean) {
    const daily = smallWins
      ? [...SMALL_WINS_MISSIONS]
      : pickMissions(DAILY_MISSIONS, MISSIONS_PER_DAY, `${userId}:dia:${day}`);
    const week = weekStart(day);
    const weekly = pickMissions(WEEKLY_MISSIONS, MISSIONS_PER_WEEK, `${userId}:semana:${week}`);
    return { daily, weekly, week };
  }

  /** Mede cada métrica uma vez por período: várias missões e conquistas perguntam a mesma coisa. */
  private meter(userId: string, ctx: MetricContext = {}) {
    const asked = new Map<string, Promise<number>>();
    return (metric: Metric, range: DayRange = {}): Promise<number> => {
      const key = `${metric}|${range.from ?? ''}|${range.to ?? ''}`;
      const running = asked.get(key) ?? this.metric(userId, metric, range, ctx);
      asked.set(key, running);
      return running;
    };
  }

  /**
   * Missões do dia e da semana (item 10): nunca obrigatórias; cumprida, rende uma vez (chave por período e missão).
   * Também confere ontem e a semana passada, para quem cumpriu e só abriu o app depois.
   */
  async evaluateMissions(
    userId: string,
    settings: GameSettings,
    now: Date = new Date(),
    known?: CharacterState,
  ): Promise<{ daily: MissionView[]; weekly: MissionView[] }> {
    const state = known ?? (await this.ledger.getState(userId));
    const tz = normalizeTzOffset(state.tzOffsetMinutes);
    const today = localDayKey(now, tz);
    const stored = state.extra?.smallWins as StoredSmallWins | undefined;
    const small = smallWinsActive({ smallWinsUntil: stored?.until ?? null, now });
    const active = gameStatus(settings) === 'active';

    const grant = async (mission: MissionDef, periodKey: string, dayKey: string) => {
      if (!active) return;
      await this.ledger.record({
        userId,
        kind: 'mission',
        deltas: { xp: mission.xp, coins: mission.coins },
        idempotencyKey: `mission:${userId}:${periodKey}:${mission.id}`,
        dayKey,
        occurredAt: now,
        source: { event: 'mission.completed', refId: mission.id },
        explanation: [`Missão cumprida: ${mission.title}`],
        meta: { missionId: mission.id, period: periodKey },
      });
    };

    // ontem e a semana passada (só para pagar o que ficou para trás)
    const yesterday = addDays(today, -1);
    const normal = this.missionsFor(userId, yesterday, false).daily;
    // as missões fáceis também, se o modo valeu em algum momento de ontem
    const past = smallWinsCovered(stored, yesterday, tz) ? [...normal, ...SMALL_WINS_MISSIONS] : normal;
    const lastWeekEnd = addDays(weekStart(today), -1);
    const lastWeek = weekStart(lastWeekEnd);
    const previous = this.missionsFor(userId, lastWeek, false);
    const current = this.missionsFor(userId, today, small);
    const todayRange = { from: today, to: today };
    const weekRange = { from: current.week, to: today };

    // As medidas saem todas de uma vez: missão e conquista pagas não entram em métrica nenhuma, então pagar antes
    // ou depois de medir dá o mesmo número. Os pagamentos seguem um a um, na ordem de antes.
    const measure = this.meter(userId);
    const progressOf = (missions: readonly MissionDef[], range: DayRange) =>
      Promise.all(missions.map(async (m) => criterionProgress(m, await measure(m.metric, range))));
    const [pastDaily, pastWeekly, daily, weekly] = await Promise.all([
      progressOf(past, { from: yesterday, to: yesterday }),
      progressOf(previous.weekly, { from: lastWeek, to: lastWeekEnd }),
      progressOf(current.daily, todayRange),
      progressOf(current.weekly, weekRange),
    ]);

    for (const [i, mission] of past.entries()) {
      if (pastDaily[i].done) await grant(mission, yesterday, yesterday);
    }
    for (const [i, mission] of previous.weekly.entries()) {
      if (pastWeekly[i].done) await grant(mission, `semana:${lastWeek}`, lastWeekEnd);
    }

    const view = async (
      mission: MissionDef,
      progress: { current: number; target: number; done: boolean },
      period: 'day' | 'week',
      key: string,
    ): Promise<MissionView> => {
      if (progress.done) await grant(mission, key, today);
      return {
        id: mission.id,
        title: mission.title,
        period,
        current: progress.current,
        target: progress.target,
        done: progress.done,
        xp: mission.xp,
        coins: mission.coins,
      };
    };
    const dailyViews: MissionView[] = [];
    for (const [i, m] of current.daily.entries()) dailyViews.push(await view(m, daily[i], 'day', today));
    const weeklyViews: MissionView[] = [];
    for (const [i, m] of current.weekly.entries()) {
      weeklyViews.push(await view(m, weekly[i], 'week', `semana:${current.week}`));
    }
    return { daily: dailyViews, weekly: weeklyViews };
  }

  // ---------------------------------------------------------------------------------------------- conquistas

  /** Conquistas por evidência (item 8): desbloqueadas uma vez, com um pouco de XP; pausado, nada desbloqueia. */
  async evaluateAchievements(
    userId: string,
    settings: GameSettings,
    ctx: MetricContext,
    now: Date = new Date(),
    known?: CharacterState,
  ): Promise<AchievementView[]> {
    const state = known ?? (await this.ledger.getState(userId));
    const unlocked = { ...((state.extra?.achievements as Record<string, string> | undefined) ?? {}) };
    const active = gameStatus(settings) === 'active';
    const today = localDayKey(now, normalizeTzOffset(state.tzOffsetMinutes));
    const views: AchievementView[] = [];
    let changed = false;

    // medidas em paralelo; o desbloqueio segue um a um (ver evaluateMissions)
    const measure = this.meter(userId, ctx);
    const measured = await Promise.all(ACHIEVEMENTS.map((def) => measure(def.metric)));
    for (const [i, def] of ACHIEVEMENTS.entries()) {
      const progress = criterionProgress(def, measured[i]);
      if (!unlocked[def.id] && progress.done && active) {
        await this.ledger.record({
          userId,
          kind: 'achievement',
          deltas: { xp: def.xp },
          idempotencyKey: `achievement:${userId}:${def.id}`,
          dayKey: today,
          occurredAt: now,
          source: { event: 'achievement.unlocked', refId: def.id },
          explanation: [`Conquista: ${def.name}`],
          meta: { achievementId: def.id },
        });
        unlocked[def.id] = now.toISOString();
        changed = true;
      }
      views.push({
        id: def.id,
        name: def.name,
        description: def.description,
        unlocked: Boolean(unlocked[def.id]),
        at: unlocked[def.id] ?? null,
        current: progress.current,
        target: progress.target,
      });
    }
    if (changed) await this.ledger.setExtra(userId, { achievements: unlocked });
    return views;
  }

  // ---------------------------------------------------------------------------------------------- vitórias pequenas

  /** Estado do modo vitórias pequenas e a oferta (3 dias seguidos de baixa conclusão, item 20). */
  async smallWins(
    userId: string,
    settings: GameSettings,
    now: Date = new Date(),
    known?: CharacterState,
  ): Promise<SmallWinsView> {
    const state = known ?? (await this.ledger.getState(userId));
    const tz = normalizeTzOffset(state.tzOffsetMinutes);
    const today = localDayKey(now, tz);
    const extra = state.extra ?? {};
    const until = (extra.smallWins as StoredSmallWins | undefined)?.until ?? null;
    const active = smallWinsActive({ smallWinsUntil: until, now });
    const durations = [...SMALL_WINS_TUNING.durations];
    if (active) return { active, until, offered: false, durations };

    const declined = typeof extra.smallWinsDeclinedOn === 'string' ? extra.smallWinsDeclinedOn : null;
    const quiet =
      declined !== null && diffDays(declined, today) < SMALL_WINS_TUNING.quietDaysAfterDecline;
    const started = typeof extra.startedDay === 'string' ? extra.startedDay : today;
    const enoughHistory = diffDays(started, today) >= SMALL_WINS_TUNING.lowDays;
    let offered = false;
    if (gameStatus(settings) === 'active' && !quiet && enoughHistory) {
      const days: string[] = [];
      for (let back = SMALL_WINS_TUNING.lowDays; back >= 1; back -= 1) days.push(addDays(today, -back));
      const counts = await Promise.all(
        days.map((day) =>
          this.ledger.count(userId, {
            dayKey: day,
            kind: { $in: ['task-completed', 'upkeep-completed'] },
          }),
        ),
      );
      offered = shouldOfferSmallWins(counts);
    }
    return { active: false, until: null, offered, durations };
  }

  /** Aceitar a oferta (opt-in): 24, 48 ou 72 h. */
  async startSmallWins(userId: string, hours: unknown, now: Date = new Date()): Promise<void> {
    if (!isSmallWinsDuration(hours)) {
      throw new BadRequestException('Escolha 24, 48 ou 72 horas.');
    }
    const until = new Date(now.getTime() + Number(hours) * 3_600_000).toISOString();
    await this.ledger.setExtra(userId, {
      smallWins: { until, startedAt: now.toISOString(), hours: Number(hours) },
    });
  }

  /** Recusar a oferta ou encerrar o modo antes da hora; a oferta só volta depois de alguns dias. */
  async stopSmallWins(userId: string, now: Date = new Date()): Promise<void> {
    const state = await this.ledger.getState(userId);
    const today = localDayKey(now, normalizeTzOffset(state.tzOffsetMinutes));
    const stored = state.extra?.smallWins as StoredSmallWins | undefined;
    const running = smallWinsActive({ smallWinsUntil: stored?.until ?? null, now });
    await this.ledger.setExtra(userId, {
      // recusar a oferta não mexe no período anterior
      ...(running ? { smallWins: { ...stored, until: null, endedAt: now.toISOString() } } : {}),
      smallWinsDeclinedOn: today,
    });
  }

  /** Nível atual a partir do XP do estado (para as conquistas de nível). */
  static levelOf(xp: number): number {
    return levelForXp(xp);
  }
}
