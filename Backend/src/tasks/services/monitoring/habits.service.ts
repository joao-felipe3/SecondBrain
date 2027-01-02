import { Injectable, BadRequestException } from '@nestjs/common';
import { Types } from 'mongoose';
import { SeriesStatus, TaskRecord } from '../../domain/task.types';
import { TaskRepository } from '../../repositories/task.repository';
import { AbsenceCalendar } from '../../../shared/absence/absence-calendar.service';
import type { AbsentDays } from '../../../shared/absence/absence.util';
import { userIdOr } from '../../../shared/user/default-user';
import { GetHabitsDashboardDto } from '../../dto/monitoring/get-habits-dashboard.dto';
import { GetHabitsDashboardResponseDto } from '../../dto/monitoring/habits-dashboard.dto';
import { isSeriesTemplate, seriesIdOf } from '../workflow/utils/habit-series.utils';
import { toDateKey, todayDateKey } from '../workflow/utils/recurring-dates.utils';
import {
  habitMetrics,
  HabitMetrics,
  occurrencesOf,
  recentDays,
  type HabitDay,
} from './utils/habit-metrics.utils';

/** Um hábito é a série inteira, não cada ocorrência. */
interface HabitSummary extends HabitMetrics {
  /** Id da série (o `parentRecurringId` das ocorrências). */
  id: string;
  /** A ocorrência aberta, se houver. */
  taskId: string | null;
  name: string;
  status: string;
  state: SeriesStatus;
  deadline: Date | null;
  /** As últimas quatro semanas, só os dias em que houve algo. */
  days: HabitDay[];
}

@Injectable()
export class TasksHabitsService {
  constructor(
    private readonly tasks: TaskRepository,
    private readonly absences: AbsenceCalendar,
  ) {}

  public async getStreakData(parentRecurringId: string): Promise<HabitMetrics> {
    if (!parentRecurringId || !Types.ObjectId.isValid(parentRecurringId)) {
      throw new BadRequestException(`Invalid ID: ${parentRecurringId}`);
    }
    const series = await this.tasks.find({ recurringSeriesOf: parentRecurringId });
    return habitMetrics(series, todayDateKey(), await this.absences.away(userIdOr(series[0]?.userId)));
  }

  public async getHabitsDashboard(
    filter: GetHabitsDashboardDto = {},
  ): Promise<GetHabitsDashboardResponseDto> {
    try {
      const inProject = filter.projectId && Types.ObjectId.isValid(filter.projectId);
      const rows = await this.tasks.find(
        { habit: true, ...(inProject ? { projectId: filter.projectId } : {}) },
        { sort: [['createdAt', -1]] },
      );
      const away = await this.absences.away(userIdOr(rows[0]?.userId));
      return this.toDashboard(this.summaries(rows, away), away, filter.projectId);
    } catch {
      throw new BadRequestException('Could not retrieve habits dashboard data');
    }
  }

  private summaries(rows: TaskRecord[], away: AbsentDays): HabitSummary[] {
    const bySeries = new Map<string, TaskRecord[]>();
    for (const row of rows) {
      const id = seriesIdOf(row);
      const series = bySeries.get(id);
      if (series) series.push(row);
      else bySeries.set(id, [row]);
    }

    const todayKey = todayDateKey();
    return [...bySeries].map(([id, series]) => {
      const template = series.find((task) => task.id === id && isSeriesTemplate(task));
      const occurrences = occurrencesOf(series);
      const open = occurrences.filter((task) => !task.isConcluded).at(-1);
      return {
        id,
        taskId: open?.id ?? null,
        name: (template ?? occurrences.at(-1) ?? series[0]).name,
        status: open?.status ?? 'done',
        state: template?.seriesStatus ?? 'active',
        ...habitMetrics(series, todayKey, away),
        days: recentDays(series, todayKey, away),
        deadline: open?.deadline ?? null,
      };
    });
  }

  private toDashboard(
    habits: HabitSummary[],
    away: AbsentDays,
    projectId?: string,
  ): GetHabitsDashboardResponseDto {
    const active = habits.filter((habit) => habit.state === 'active' && habit.taskId);
    const tracked = habits.filter((habit) => habit.completedCount + habit.missedCount > 0);
    const todayKey = todayDateKey();
    const dueTodayHabits = active
      .filter((habit) => habit.deadline && away.dueOn(toDateKey(habit.deadline)) === todayKey)
      .map((habit) => ({ id: habit.taskId!, name: habit.name, deadline: habit.deadline }));

    return {
      projectId,
      totalHabits: habits.length,
      activeHabits: active.length,
      averageAderencePercent: tracked.length
        ? Math.round(tracked.reduce((sum, habit) => sum + habit.aderencePercent, 0) / tracked.length)
        : 0,
      streaksOver7Days: habits.filter((habit) => habit.currentStreak >= 7).length,
      dueTodayCount: dueTodayHabits.length,
      dueTodayHabits,
      habits,
    };
  }
}
