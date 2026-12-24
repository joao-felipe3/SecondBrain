import { ConflictException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { inLightWeek } from '../../../mirror/rules/light-week.util';
import { CyclePlanService } from '../../../mirror/services/cycle-plan.service';
import { RoutineService } from '../../../routine/routine.service';
import { isMuted } from '../../../settings/muted-suggestions';
import { SettingsService } from '../../../settings/settings.service';
import { TaskRepository } from '../../../tasks/repositories/task.repository';
import { TasksWriteService } from '../../../tasks/services/workflow/write.service';
import type { WeekAdjustmentDto, WeekFitQueryDto } from '../../dto/day-plan.dto';
import { WeekAdjustment, type LastAdjustment } from '../../schemas/week-adjustment.schema';
import { DayPlanService } from './day-plan.service';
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

const NOTHING: WeekFit = { tight: false, proposals: [], undated: 0, overdue: 0 };
const CHANGED = 'A semana mudou. Veja as propostas de novo.';

/** Meio-dia do dia que o cliente diz ser hoje: o servidor não decide a data. */
const noonOf = ({ date, tzOffsetMinutes = 0 }: Pick<WeekFitQueryDto, 'date' | 'tzOffsetMinutes'>) =>
  new Date(Date.parse(`${date}T12:00:00.000Z`) + tzOffsetMinutes * 60_000);

/** Ajustar a semana quando ela não cabe (Fase 15B, item 24, ADR-032). Nada muda sem a pessoa aceitar. */
@Injectable()
export class WeekFitService {
  constructor(
    @InjectModel(WeekAdjustment.name) private readonly answers: Model<WeekAdjustment>,
    private readonly dayPlan: DayPlanService,
    private readonly cyclePlans: CyclePlanService,
    private readonly routine: RoutineService,
    private readonly settings: SettingsService,
    private readonly tasks: TaskRepository,
    private readonly writer: TasksWriteService,
  ) {}

  async view(userId: string, query: WeekFitQueryDto): Promise<WeekFitView> {
    return { ...(await this.fit(userId, query)), undo: null };
  }

  /** As propostas são refeitas aqui: só vale aceitar o que ainda faz sentido e é igual ao que a pessoa leu. */
  async decide(userId: string, body: WeekAdjustmentDto): Promise<WeekFitView> {
    if (body.choice === 'undo') return this.undo(userId, body);
    const { proposals } = await this.fit(userId, body);
    const proposal = proposals.find(({ key }) => key === body.key);
    if (!proposal || String(proposal.to) !== body.to) throw new ConflictException(CHANGED);
    if (body.choice === 'ignore') {
      await this.ignore(userId, proposal.key, body.date);
      return this.view(userId, body);
    }
    const last =
      proposal.kind === 'move'
        ? await this.move(proposal, body)
        : await this.ease(userId, proposal, noonOf(body));
    await this.answers.updateOne({ userId: { $eq: userId } }, { $set: { last } }, { upsert: true });
    return { ...(await this.fit(userId, body)), undo: last.key };
  }

  private async fit(userId: string, query: WeekFitQueryDto): Promise<WeekFit> {
    const settings = await this.settings.getSettings(userId).catch(() => null);
    if (isMuted(settings, 'week-adjust')) return NOTHING;
    const [{ tasks, context }, goals, answers] = await Promise.all([
      this.dayPlan.load({ ...query, userId }),
      this.goals(userId, noonOf(query)),
      this.answers.findOne({ userId: { $eq: userId } }).lean(),
    ]);
    const { capacity, leftToday } = await this.freeTime(userId, query, context);
    return fitWeek({
      tasks,
      today: query.date,
      tzOffsetMinutes: context.tzOffsetMinutes,
      capacity,
      leftToday,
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
    { date, nowMinute }: WeekFitQueryDto,
    context: PlanContext,
  ): Promise<{ capacity: number[]; leftToday: number }> {
    const { capacityMinutes, todayCapacityMinutes, lightWeek } = context;
    const mode = capacityMinutes ? (todayCapacityMinutes ?? capacityMinutes) / capacityMinutes : 1;
    const routine = await this.routine.freeTimeFrom(userId, date, WEEK_FIT_SPAN, nowMinute);
    const share = (day: string, i: number) =>
      i === 0 ? mode : lightWeek && inLightWeek(lightWeek, day) ? lightWeek.factor : 1;
    const capacity = Array.from({ length: WEEK_FIT_SPAN }, (_, i) =>
      Math.round((routine?.days[i] ?? capacityMinutes) * share(addDays(date, i), i)),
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
    { tzOffsetMinutes }: WeekFitQueryDto,
  ): Promise<LastAdjustment> {
    const task = await this.tasks.findById(taskId);
    if (!task || task.isConcluded) throw new ConflictException(CHANGED);
    // como o resto do app grava os prazos
    const next = noonOf({ date: to, tzOffsetMinutes });
    await this.writer.update(taskId, { deadline: next }, { advised: true });
    return { key, kind: 'move', taskId, from: new Date(task.deadline), to: next };
  }

  private async ease(
    userId: string,
    { key, role, projectId, to }: Extract<WeekProposal, { kind: 'goal' }>,
    now: Date,
  ): Promise<LastAdjustment> {
    const from = await this.cyclePlans.easeWeek(userId, role, projectId, to, now);
    if (from === undefined) throw new ConflictException(CHANGED);
    return { key, kind: 'goal', role, projectId, from, to };
  }

  /** Só desfaz se nada mudou depois; o que foi desfeito conta como ignorado. */
  private async undo(userId: string, body: WeekAdjustmentDto): Promise<WeekFitView> {
    const last = (await this.answers.findOne({ userId: { $eq: userId } }).lean())?.last;
    if (!last || last.key !== body.key) throw new ConflictException(CHANGED);
    if (last.kind === 'move') {
      const task = await this.tasks.findById(last.taskId);
      if (!task || new Date(task.deadline).getTime() !== new Date(last.to).getTime()) {
        throw new ConflictException('A tarefa já mudou de novo.');
      }
      await this.writer.update(last.taskId, { deadline: new Date(last.from) }, { advised: true });
    } else if (
      (await this.cyclePlans.easeWeek(userId, last.role, last.projectId, last.from, noonOf(body))) ===
      undefined
    ) {
      throw new ConflictException('O plano já mudou.');
    }
    await this.ignore(userId, last.key, body.date);
    return this.view(userId, body);
  }

  private async ignore(userId: string, key: string, today: string): Promise<void> {
    const answers = await this.answers.findOne({ userId: { $eq: userId } }).lean();
    const kept = (answers?.ignored ?? []).filter((item) => item.until >= today && item.key !== key);
    const until = addDays(today, WEEK_FIT_TUNING.days - 1);
    await this.answers.updateOne(
      { userId: { $eq: userId } },
      { $set: { ignored: [...kept, { key, until }], last: null } },
      { upsert: true },
    );
  }
}
