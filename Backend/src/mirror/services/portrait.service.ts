import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { addDays, localDayKey } from '../../gamification/rules/game-days.util';
import { CharacterService } from '../../gamification/services/character.service';
import { DayEnergyService } from '../../gamification/services/day-energy.service';
import { TaskHistoryService } from '../../journal/services/task-history.service';
import { PomodoroSession } from '../../pomodoro/pomodoro-session.schema';
import { RoutineService } from '../../routine/routine.service';
import { PORTRAIT_TUNING, focusPortrait, type FocusPortrait } from '../rules/portrait.util';

const DAY_MS = 86_400_000;

/** O que o app já sabe da pessoa; `null` em cada coisa que ainda não sabe. */
export interface PortraitView extends FocusPortrait {
  windowDays: number;
  /** Média livre por dia, na próxima semana, tirando a rotina. */
  freeMinutesPerDay: number | null;
  /** Energia média das manhãs com check-in. */
  morningEnergy: number | null;
  focusMinutesPerWeek: number | null;
  /** Tarefas concluídas e adiadas no período. */
  concluded: number;
  postponed: number;
}

@Injectable()
export class PortraitService {
  constructor(
    @InjectModel(PomodoroSession.name) private readonly sessions: Model<PomodoroSession>,
    private readonly character: CharacterService,
    private readonly dayEnergy: DayEnergyService,
    private readonly routine: RoutineService,
    private readonly history: TaskHistoryService,
  ) {}

  async view(userId: string, now: Date = new Date()): Promise<PortraitView> {
    const { windowDays } = PORTRAIT_TUNING;
    const since = new Date(now.getTime() - windowDays * DAY_MS);
    const end = new Date(now.getTime() + 1);
    const [tz, settings] = await Promise.all([
      this.character.tzOf(userId),
      this.character.settingsOf(userId),
    ]);
    const [energy, freeMinutesPerDay, rows, concluded, postponed] = await Promise.all([
      this.dayEnergy.view(userId, settings, now),
      this.freeMinutes(userId, localDayKey(now, tz)),
      this.sessions
        .find({
          userId: { $eq: userId },
          kind: { $in: ['focus', 'maker', 'sprint'] },
          startedAt: { $gte: since },
        })
        .select({ startedAt: 1, actualSeconds: 1, quality: 1 })
        .sort({ startedAt: 1 })
        .lean(),
      this.history.between(userId, 'completed', since, end),
      this.history.between(userId, 'postponed', since, end),
    ]);
    const samples = rows.map(({ startedAt, actualSeconds, quality }) => {
      const local = new Date(startedAt.getTime() - tz * 60_000);
      return {
        minutes: actualSeconds / 60,
        atMinute: local.getUTCHours() * 60 + local.getUTCMinutes(),
        quality: quality ?? null,
      };
    });
    const total = samples.reduce((sum, { minutes }) => sum + minutes, 0);
    // quem começou há duas semanas não é comparado com dois meses
    const weeks = rows.length ? (now.getTime() - rows[0].startedAt.getTime()) / (7 * DAY_MS) : 0;
    return {
      windowDays,
      ...focusPortrait(samples),
      freeMinutesPerDay,
      morningEnergy: energy.average,
      focusMinutesPerWeek: weeks >= 1 ? Math.round(total / weeks) : null,
      concluded: concluded.length,
      postponed: postponed.length,
    };
  }

  /** Sem rotina cadastrada, o dia livre inteiro não diz nada sobre a pessoa. */
  private async freeMinutes(userId: string, today: string): Promise<number | null> {
    const days = Array.from({ length: 7 }, (_, i) => addDays(today, i));
    const budgets = await Promise.all(days.map((day) => this.routine.budget(userId, day)));
    if (!budgets.some((budget) => budget.hasRoutine)) return null;
    return Math.round(budgets.reduce((sum, budget) => sum + budget.freeMinutes, 0) / days.length);
  }
}
