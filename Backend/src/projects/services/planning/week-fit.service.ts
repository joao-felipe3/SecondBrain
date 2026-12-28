import { ConflictException, Injectable, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { localDayKey } from '../../../gamification/rules/game-days.util';
import { cycleDayOn, type PlanRole } from '../../../mirror/rules/cycle-plan.util';
import { inLightWeek } from '../../../mirror/rules/light-week.util';
import { CyclePlanService } from '../../../mirror/services/cycle-plan.service';
import { RoutineService } from '../../../routine/routine.service';
import { isMuted } from '../../../settings/muted-suggestions';
import { SettingsService } from '../../../settings/settings.service';
import { AppChangesService } from '../../../shared/app-changes/app-changes.service';
import { durationText, shortDay } from '../../../shared/text/labels';
import { TaskRepository } from '../../../tasks/repositories/task.repository';
import { TasksWriteService } from '../../../tasks/services/workflow/write.service';
import type { WeekAdjustmentDto, WeekFitQueryDto } from '../../dto/day-plan.dto';
import { WeekAdjustment } from '../../schemas/week-adjustment.schema';
import { DEFAULT_CAPACITY_MINUTES, DayPlanService } from './day-plan.service';
import { addDays, type PlanContext } from './day-plan.util';
import {
  WEEK_FIT_SPAN,
  WEEK_FIT_TUNING,
  fitWeek,
  type WeekFit,
  type WeekGoal,
  type WeekProposal,
} from './week-fit.util';

export interface WeekFitView extends WeekFit {
  /** Depois de aceitar: o que dá para desfazer. */
  undo: string | null;
}

/** O que é preciso guardar para desfazer. Os campos de `Date` voltam do Mongo como `Date`. */
type Applied = { key: string; tzOffsetMinutes: number } & (
  | { kind: 'move'; taskId: string; from: Date; to: Date }
  | {
      kind: 'goal';
      role: PlanRole;
      projectId: string;
      from: number | null;
      to: number;
      /** O último dia da semana do plano: depois dele, a meta menor já não vale. */
      until: string;
    }
);

/** Mudou a conta das propostas? Suba: o registro de mudanças guarda qual versão decidiu. */
const RULE_VERSION = 1;

const NOTHING: WeekFit = { tight: false, proposals: [], undated: 0, overdue: 0 };
const CHANGED = 'A semana mudou. Veja as propostas de novo.';

/** Meio-dia do dia que o cliente diz ser hoje: o servidor não decide a data. */
const noonOf = ({ date, tzOffsetMinutes = 0 }: Pick<WeekFitQueryDto, 'date' | 'tzOffsetMinutes'>) =>
  new Date(Date.parse(`${date}T12:00:00.000Z`) + tzOffsetMinutes * 60_000);

const changeKey = (date: string, key: string) => `week-adjust:${date}:${key}`;

const titleOf = (item: WeekProposal): string =>
  item.kind === 'move'
    ? `“${item.name}” foi de ${shortDay(item.from)} para ${shortDay(item.to)}`
    : `Meta de ${item.name}, só naquela semana: de ${durationText(item.from)} para ${durationText(item.to)}`;

const reasonOf = ({ until, work, free }: WeekProposal): string =>
  `Você aceitou. Até ${shortDay(until)} havia ${durationText(work)} de trabalho para ${durationText(free)} de tempo livre.`;

/** Ajustar a semana quando ela não cabe (Fase 15B, item 24, ADR-032). Nada muda sem a pessoa aceitar. */
@Injectable()
export class WeekFitService implements OnModuleInit {
  constructor(
    @InjectModel(WeekAdjustment.name) private readonly answers: Model<WeekAdjustment>,
    private readonly dayPlan: DayPlanService,
    private readonly cyclePlans: CyclePlanService,
    private readonly routine: RoutineService,
    private readonly settings: SettingsService,
    private readonly tasks: TaskRepository,
    private readonly writer: TasksWriteService,
    private readonly changes: AppChangesService,
  ) {}

  onModuleInit(): void {
    this.changes.register('week-adjust', {
      days: WEEK_FIT_TUNING.days,
      undo: (userId, data, now) => this.revert(userId, data as unknown as Applied, now),
    });
  }

  async view(userId: string, query: WeekFitQueryDto): Promise<WeekFitView> {
    return { ...(await this.fit(userId, query)), undo: null };
  }

  /** As propostas são refeitas aqui: só vale aceitar o que ainda faz sentido e é igual ao que a pessoa leu. */
  async decide(userId: string, body: WeekAdjustmentDto): Promise<WeekFitView> {
    if (body.choice === 'undo') {
      const change = await this.changes.standing(userId, changeKey(body.date, body.key));
      if (!change) throw new ConflictException(CHANGED);
      await this.changes.undo(userId, String(change._id));
      return this.view(userId, body);
    }
    const { proposals } = await this.fit(userId, body);
    const proposal = proposals.find(({ key }) => key === body.key);
    if (!proposal || String(proposal.to) !== body.to) throw new ConflictException(CHANGED);
    if (body.choice === 'ignore') {
      await this.ignore(userId, proposal.key, body.date);
      return this.view(userId, body);
    }
    const data =
      proposal.kind === 'move'
        ? await this.move(proposal, body)
        : await this.ease(userId, proposal, body);
    const { until, work, free } = proposal;
    await this.changes.record(userId, {
      source: 'week-adjust',
      key: changeKey(body.date, proposal.key),
      title: titleOf(proposal),
      reason: reasonOf(proposal),
      version: RULE_VERSION,
      basis: { until, work, free },
      data,
    });
    return { ...(await this.fit(userId, body)), undo: proposal.key };
  }

  private async fit(userId: string, query: WeekFitQueryDto): Promise<WeekFit> {
    const settings = await this.settings.getSettings(userId).catch(() => null);
    if (isMuted(settings, 'week-adjust')) return NOTHING;
    const [{ tasks, context }, goals, answers] = await Promise.all([
      this.dayPlan.load({ ...query, userId }),
      this.goals(userId, noonOf(query)),
      this.answers.findOne({ userId: { $eq: userId } }).lean(),
    ]);
    if (context.away?.has(query.date)) return NOTHING;
    const { capacity, leftToday } = await this.freeTime(userId, query, context);
    return fitWeek({
      tasks,
      today: query.date,
      tzOffsetMinutes: context.tzOffsetMinutes,
      capacity,
      leftToday,
      away: context.away,
      goals,
      ignored: new Set(
        (answers?.ignored ?? []).filter(({ until }) => until >= query.date).map(({ key }) => key),
      ),
      unlocks: context.unlocks,
      projectDeadlineDays: context.projectDeadlineDays,
    });
  }

  /** O tempo livre de cada dia: a rotina dele, ou a capacidade das configurações; a semana leve e o modo do dia encolhem. */
  private async freeTime(
    userId: string,
    { date, nowMinute, capacityMinutes: asked = DEFAULT_CAPACITY_MINUTES }: WeekFitQueryDto,
    context: PlanContext,
  ): Promise<{ capacity: number[]; leftToday: number }> {
    const { capacityMinutes, todayCapacityMinutes, lightWeek, cycleSchedule, away } = context;
    const mode = capacityMinutes ? (todayCapacityMinutes ?? capacityMinutes) / capacityMinutes : 1;
    const routine = await this.routine.freeTimeFrom(userId, date, WEEK_FIT_SPAN, nowMinute);
    // sem rotina, o número fixo das configurações, menos os compromissos de cada dia
    const taken = routine ? [] : await this.routine.commitmentMinutesFrom(userId, date, WEEK_FIT_SPAN);
    const share = (day: string, i: number) => {
      if (away?.has(day)) return 0;
      if (i === 0) return mode;
      const lightFactor = lightWeek && inLightWeek(lightWeek, day) ? lightWeek.factor : 1;
      const cycleFactor = cycleDayOn(cycleSchedule, day)?.capacityFactor ?? 1;
      return Math.min(lightFactor, cycleFactor);
    };
    const capacity = Array.from({ length: WEEK_FIT_SPAN }, (_, i) =>
      Math.round((routine?.days[i] ?? Math.max(0, asked - taken[i])) * share(addDays(date, i), i)),
    );
    const left = routine ? Math.round(routine.leftToday * mode) : 24 * 60 - nowMinute;
    return { capacity, leftToday: Math.min(capacity[0], left) };
  }

  private async goals(userId: string, now: Date): Promise<WeekGoal[]> {
    const { plan } = await this.cyclePlans.view(userId, now);
    if (!plan || plan.over) return [];
    return ([['main', plan.main] as const, ['support', plan.support] as const] as const).flatMap(
      ([role, side]) =>
        side?.name
          ? {
              projectId: side.projectId,
              role,
              name: side.name,
              goal: side.weekGoal,
              minutes: side.minutes,
              until: plan.current.to,
            }
          : [],
    );
  }

  /** Mudar de dia por sugestão do app não conta como adiamento. */
  private async move(
    { key, taskId, to }: Extract<WeekProposal, { kind: 'move' }>,
    { tzOffsetMinutes = 0 }: WeekFitQueryDto,
  ): Promise<Applied> {
    const task = await this.tasks.findById(taskId);
    if (!task?.deadline || task.isConcluded) throw new ConflictException(CHANGED);
    // como o resto do app grava os prazos
    const next = noonOf({ date: to, tzOffsetMinutes });
    await this.writer.update(taskId, { deadline: next }, { advised: true });
    return { key, tzOffsetMinutes, kind: 'move', taskId, from: new Date(task.deadline), to: next };
  }

  private async ease(
    userId: string,
    { key, role, projectId, to }: Extract<WeekProposal, { kind: 'goal' }>,
    query: WeekFitQueryDto,
  ): Promise<Applied> {
    const now = noonOf(query);
    const goal = (await this.goals(userId, now)).find((item) => item.role === role);
    const from = goal && (await this.cyclePlans.easeWeek(userId, role, projectId, to, now));
    if (!goal || from === undefined) throw new ConflictException(CHANGED);
    const { tzOffsetMinutes = 0 } = query;
    return { key, tzOffsetMinutes, kind: 'goal', role, projectId, from, to, until: goal.until };
  }

  /** Só desfaz se nada mudou depois; o que foi desfeito conta como ignorado. */
  private async revert(userId: string, applied: Applied, now: Date): Promise<void> {
    const today = localDayKey(now, applied.tzOffsetMinutes);
    if (applied.kind === 'move') {
      const task = await this.tasks.findById(applied.taskId);
      if (!task?.deadline || new Date(task.deadline).getTime() !== applied.to.getTime()) {
        throw new ConflictException('A tarefa já mudou de novo.');
      }
      await this.writer.update(applied.taskId, { deadline: applied.from }, { advised: true });
    } else {
      const { role, projectId, from, until } = applied;
      if (today > until) throw new ConflictException('A semana deste ajuste já passou.');
      if ((await this.cyclePlans.easeWeek(userId, role, projectId, from, now)) === undefined) {
        throw new ConflictException('O plano já mudou.');
      }
    }
    await this.ignore(userId, applied.key, today);
  }

  private async ignore(userId: string, key: string, today: string): Promise<void> {
    const answers = await this.answers.findOne({ userId: { $eq: userId } }).lean();
    const kept = (answers?.ignored ?? []).filter((item) => item.until >= today && item.key !== key);
    const until = addDays(today, WEEK_FIT_TUNING.days - 1);
    await this.answers.updateOne(
      { userId: { $eq: userId } },
      { $set: { ignored: [...kept, { key, until }] } },
      { upsert: true },
    );
  }
}
