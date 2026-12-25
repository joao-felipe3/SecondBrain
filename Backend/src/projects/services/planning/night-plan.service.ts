import {
  ConflictException,
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleInit,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { PROMPT_CATALOG } from '../../../ai/registry/prompt-catalog';
import { DayPlanExplainAiService } from '../../../ai/services/tasks/day-plan-explain-ai.service';
import { envString } from '../../../config/env';
import { addDays, localDayKey, normalizeTzOffset } from '../../../gamification/rules/game-days.util';
import type { GameSettings } from '../../../gamification/game-settings.types';
import { DayEnergyService } from '../../../gamification/services/day-energy.service';
import { EffortService } from '../../../gamification/services/effort.service';
import { GameLedgerService } from '../../../gamification/services/game-ledger.service';
import { AnchorService } from '../../../routine/anchor.service';
import type { DayPlacement } from '../../../routine/day-layout/day-layout.schema';
import { DayLayoutService } from '../../../routine/day-layout/day-layout.service';
import { RoutineService } from '../../../routine/routine.service';
import { isMuted } from '../../../settings/muted-suggestions';
import { SettingsService } from '../../../settings/settings.service';
import { AbsenceCalendar } from '../../../shared/absence/absence-calendar.service';
import { AppChangesService } from '../../../shared/app-changes/app-changes.service';
import { JobQueue } from '../../../shared/jobs/job-queue.service';
import { shortDay } from '../../../shared/text/labels';
import { DEFAULT_USER_ID } from '../../../shared/user/default-user';
import { TaskRepository } from '../../../tasks/repositories/task.repository';
import type { NightPlanAnswerDto, NightPlanQueryDto } from '../../dto/day-plan.dto';
import { NightPlan, type NightPlanStatus, type NightPlanWording } from '../../schemas/night-plan.schema';
import { DayPlanService } from './day-plan.service';
import { MINUTES_PER_POMODORO } from './day-plan.util';
import {
  NIGHT_PLAN_TUNING,
  NIGHT_PLAN_VERSION,
  focusDiff,
  nextFive,
  nightCandidates,
  pickFocuses,
  rankCandidates,
  type Focus,
  type Morning,
  type NightPlanInput,
} from './night-plan.util';

export interface FocusView extends Focus {
  name: string;
  why: string;
  /** A janela livre em que ele entra. */
  start: number | null;
  end: number | null;
  /** Há outra tarefa para pôr no lugar dele? */
  canSwap: boolean;
}

export interface NightPlanView {
  /** `none`: não há sugestão, ou a pessoa já montou o dia. */
  status: NightPlanStatus | 'none';
  focuses: FocusView[];
  /** Alguma tarefa já foi trocada: dá para voltar atrás. */
  swapped: boolean;
}

/** O que é preciso guardar para desfazer. */
interface Applied {
  day: string;
  placements: DayPlacement[];
  resumeAt: number | null;
  before: { placements: DayPlacement[]; resumeAt: number | null };
}

const KIND = 'night-plan';
const PROMPT = 'tasks.day-plan-explain';
/** Os 3 focos e 2 de reserva, para a troca também ter motivo escrito. */
const WORDED = 5;
const NONE: NightPlanView = { status: 'none', focuses: [], swapped: false };
const CHANGED = 'A sugestão mudou. Veja de novo.';
/** Sem nada da manhã: a conta como ela é feita à noite. */
const NIGHT: Morning = { nowMinute: 0, factor: 1, energy: null };

const changeKey = (day: string) => `${KIND}:${day}`;
const sameLayout = (a: Applied['before'], b: Applied['before']) =>
  a.resumeAt === b.resumeAt && JSON.stringify(a.placements) === JSON.stringify(b.placements);
const namesOf = ({ candidates }: NightPlanInput, ids: string[]) =>
  ids.map((id) => `“${candidates.find((item) => item.id === id)?.name ?? ''}”`).join(', ');

function describe(
  { candidates, windows }: NightPlanInput,
  wording: NightPlanWording | null,
  focuses: Focus[],
): FocusView[] {
  const whys = new Map(wording?.whys.map(({ id, why }) => [id, why]));
  return focuses.map((focus) => {
    const task = candidates.find(({ id }) => id === focus.id)!;
    const window = focus.window === null ? null : windows[focus.window];
    return {
      ...focus,
      name: task.name,
      // sem a IA, as razões da regra já dizem o motivo
      why: whys.get(focus.id) ?? task.reasons.slice(0, 2).join(' · '),
      start: window?.start ?? null,
      end: window?.end ?? null,
      canSwap: false,
    };
  });
}

/**
 * O plano da noite (Fase 16, ADR-036): de madrugada, monta até 3 focos para o dia. Uma regra escolhe, a IA só escreve o
 * motivo, e nada muda no dia sem a pessoa aceitar.
 */
@Injectable()
export class NightPlanService implements OnModuleInit, OnApplicationBootstrap {
  private readonly logger = new Logger(NightPlanService.name);

  constructor(
    @InjectModel(NightPlan.name) private readonly plans: Model<NightPlan>,
    private readonly dayPlan: DayPlanService,
    private readonly routine: RoutineService,
    private readonly anchors: AnchorService,
    private readonly layouts: DayLayoutService,
    private readonly effort: EffortService,
    private readonly dayEnergy: DayEnergyService,
    private readonly ledger: GameLedgerService,
    private readonly settings: SettingsService,
    private readonly explainAi: DayPlanExplainAiService,
    private readonly tasks: TaskRepository,
    private readonly queue: JobQueue,
    private readonly changes: AppChangesService,
    private readonly absences: AbsenceCalendar,
  ) {}

  onModuleInit(): void {
    this.queue.register(KIND, ({ day }) => this.runJob(String(day)));
    this.changes.register('night-plan', {
      days: 1,
      undo: (userId, data) => this.revert(userId, data as unknown as Applied),
    });
  }

  async onApplicationBootstrap(): Promise<void> {
    if (envString('NODE_ENV') === 'test') return;
    await this.schedule().catch((error: unknown) =>
      this.logger.warn(`Plano da noite: ${String(error)}`),
    );
  }

  // -------------------------------------------------------------------------------------------------------- à noite

  /** Marca a montagem de hoje e a de amanhã. A de hoje roda logo se a hora já passou com o servidor desligado. */
  async schedule(now: Date = new Date()): Promise<void> {
    const tz = await this.tzOf(DEFAULT_USER_ID);
    const today = localDayKey(now, tz);
    for (const day of [today, addDays(today, 1)]) {
      const at = Date.parse(`${day}T00:00:00.000Z`) + (tz + NIGHT_PLAN_TUNING.buildAtMinute) * 60_000;
      await this.queue.add(KIND, `${DEFAULT_USER_ID}:${day}`, { day }, new Date(at));
    }
  }

  /** Marca a próxima antes de montar esta: uma falha não interrompe as noites seguintes. */
  private async runJob(day: string): Promise<void> {
    const now = new Date();
    await this.schedule(now);
    if (day === localDayKey(now, await this.tzOf(DEFAULT_USER_ID)))
      await this.build(DEFAULT_USER_ID, day);
  }

  /** Monta a sugestão do dia, uma vez só: repetir o trabalho não troca o que a pessoa já viu. */
  async build(userId: string, day: string, now: Date = new Date()): Promise<void> {
    if (await this.plans.exists({ userId: { $eq: userId }, day: { $eq: day } })) return;
    const settings = await this.settings.getSettings(userId);
    if (isMuted(settings, 'night-plan')) return;
    if ((await this.absences.away(userId)).has(day)) return;
    const tzOffsetMinutes = await this.tzOf(userId);
    const input = await this.inputOf(userId, settings, day, tzOffsetMinutes, now);
    const wording = await this.write(userId, input, settings?.dayPlanAiEnabled !== false);
    await this.plans.updateOne(
      { userId: { $eq: userId }, day: { $eq: day } },
      { $setOnInsert: { version: NIGHT_PLAN_VERSION, tzOffsetMinutes, input, wording, builtAt: now } },
      { upsert: true },
    );
  }

  private async inputOf(
    userId: string,
    settings: Awaited<ReturnType<SettingsService['getSettings']>>,
    day: string,
    tzOffsetMinutes: number,
    now: Date,
  ): Promise<NightPlanInput> {
    const [{ tasks, context }, budget, { anchors }, yesterday] = await Promise.all([
      this.dayPlan.load({
        userId,
        date: day,
        tzOffsetMinutes,
        capacityMinutes: settings?.dailyCapacityMinutes,
        weightDeadline: settings?.planWeightDeadline,
        weightPriority: settings?.planWeightPriority,
        weightWave: settings?.planWeightWave,
        weightDependencies: settings?.planWeightDependencies,
      }),
      this.routine.budget(userId, day),
      this.anchors.day(userId, day, tzOffsetMinutes, now),
      this.layouts.get(userId, addDays(day, -1)),
    ]);
    const candidates = nightCandidates(
      tasks,
      context,
      new Map(anchors.flatMap(({ start, stack }) => stack.map(({ id }) => [id, start] as const))),
      new Set(yesterday.placements.map(({ taskId }) => taskId)),
    );
    const forecast = await this.effort.forecast(userId, day, candidates, now);
    return {
      date: day,
      seed: day,
      capacityMinutes: context.capacityMinutes,
      energy: forecast.energy?.level ?? null,
      routineCost: forecast.routineCost,
      windows: budget.windows,
      candidates: candidates.map((item) => ({ ...item, cost: forecast.tasks[item.id]?.cost ?? null })),
    };
  }

  /** A IA recebe só o nome e as razões de poucas tarefas, já escolhidas, e o pedido fica guardado. */
  private async write(
    userId: string,
    input: NightPlanInput,
    aiEnabled: boolean,
  ): Promise<NightPlanWording | null> {
    const chosen = pickFocuses(input, NIGHT).map(({ id }) => id);
    if (!chosen.length || !aiEnabled) return null;
    const ranked = rankCandidates(input);
    const order = [
      ...ranked.filter(({ id }) => chosen.includes(id)),
      ...ranked.filter(({ id }) => !chosen.includes(id)),
    ];
    const sent = order.slice(0, WORDED).map(({ id, name, reasons }) => ({ id, name, reasons }));
    const answer = await this.explainAi.explain(
      {
        userId,
        today: input.date,
        capacityPomodoros: Math.floor(input.capacityMinutes / MINUTES_PER_POMODORO),
        tasks: sent,
      },
      true,
    );
    return {
      prompt: PROMPT,
      version: PROMPT_CATALOG[PROMPT].version,
      sent,
      whys: answer.available ? answer.items : [],
      failure: answer.available ? '' : answer.reason,
    };
  }

  // ------------------------------------------------------------------------------------------------------- de manhã

  async view(userId: string, query: NightPlanQueryDto): Promise<NightPlanView> {
    const plan = await this.planOf(userId, query.date);
    if (!plan || isMuted(await this.settings.getSettings(userId).catch(() => null), 'night-plan')) {
      return NONE;
    }
    if (plan.status === 'ignored') return { ...NONE, status: 'ignored' };
    if (plan.accepted) {
      const { input, focuses } = plan.accepted;
      return { ...NONE, status: 'accepted', focuses: describe(input, plan.wording, focuses) };
    }
    // quem já montou o dia não precisa de sugestão
    if ((await this.layouts.get(userId, query.date)).placements.length) return NONE;
    const { focuses } = await this.compute(userId, plan, query.nowMinute);
    return focuses.length ? { status: 'open', focuses, swapped: plan.skipped.length > 0 } : NONE;
  }

  /** Só vale responder ao que está na tela: se os focos mudaram, a pessoa vê de novo antes. */
  async answer(userId: string, body: NightPlanAnswerDto): Promise<NightPlanView> {
    const plan = await this.planOf(userId, body.date);
    if (!plan) throw new ConflictException(CHANGED);
    const mine = { _id: plan._id };
    if (body.choice === 'undo') {
      await this.undo(userId, plan);
      return this.view(userId, body);
    }
    const { status, focuses } = await this.view(userId, body);
    const read = focuses.map(({ id }) => id).join();
    if (status !== 'open' || read !== body.focusIds.join()) throw new ConflictException(CHANGED);
    if (body.choice === 'accept') {
      await this.accept(userId, plan, body);
    } else if (body.choice === 'ignore') {
      await this.plans.updateOne({ ...mine, status: 'open' }, { $set: { status: 'ignored' } });
    } else {
      const out = focuses.find(({ id }) => id === body.taskId);
      if (!out) throw new ConflictException(CHANGED);
      await this.plans.updateOne({ ...mine, status: 'open' }, { $addToSet: { skipped: out.id } });
    }
    return this.view(userId, body);
  }

  private async accept(userId: string, plan: StoredPlan, body: NightPlanAnswerDto): Promise<void> {
    const { day } = plan;
    const { input, picked, first, morning } = await this.compute(userId, plan, body.nowMinute);
    // marca antes de mexer no dia: dois toques não aceitam duas vezes
    const { modifiedCount } = await this.plans.updateOne(
      { _id: plan._id, status: 'open' },
      { $set: { status: 'accepted', accepted: { focuses: picked, input, morning } } },
    );
    if (!modifiedCount) throw new ConflictException(CHANGED);
    try {
      const { placements, resumeAt } = await this.layouts.get(userId, day);
      const from = nextFive(body.nowMinute);
      const applied: Applied = {
        day,
        placements: picked.flatMap(({ id, window }) =>
          window === null ? [] : [{ taskId: id, window }],
        ),
        resumeAt: input.windows.some(({ start }) => start < from) ? from : null,
        before: { placements, resumeAt },
      };
      await this.layouts.save(userId, applied);
      const diff = focusDiff(first, picked);
      const swaps = diff.out.length ? ` Você tirou ${namesOf(input, diff.out)}.` : '';
      await this.changes.record(userId, {
        source: 'night-plan',
        key: changeKey(day),
        title: `Focos de ${shortDay(day)}: ${namesOf(
          input,
          picked.map(({ id }) => id),
        )}`,
        reason: `Você aceitou a sugestão do dia.${swaps}`,
        version: plan.version,
        basis: { seed: input.seed, capacityMinutes: input.capacityMinutes, ...morning, diff },
        data: { ...applied },
      });
    } catch (error) {
      await this.plans.updateOne({ _id: plan._id }, { $set: { status: 'open', accepted: null } });
      throw error;
    }
  }

  /** Volta um passo: o dia aceito, o "Ignorar" ou a última troca. */
  private async undo(userId: string, plan: StoredPlan): Promise<void> {
    if (plan.status === 'accepted') {
      const change = await this.changes.standing(userId, changeKey(plan.day));
      if (!change) throw new ConflictException(CHANGED);
      await this.changes.undo(userId, String(change._id));
    } else if (plan.status === 'ignored') {
      await this.plans.updateOne({ _id: plan._id, status: 'ignored' }, { $set: { status: 'open' } });
    } else {
      await this.plans.updateOne({ _id: plan._id, status: 'open' }, { $pop: { skipped: 1 } });
    }
  }

  /** Só desfaz se o dia ainda está como o app deixou. */
  private async revert(userId: string, applied: Applied): Promise<void> {
    const { day, before } = applied;
    if (!sameLayout(await this.layouts.get(userId, day), applied)) {
      throw new ConflictException('Você já mexeu neste dia. Ajuste pela tela do dia.');
    }
    await this.layouts.save(userId, { day, ...before });
    await this.plans.updateOne(
      { userId: { $eq: userId }, day: { $eq: day }, status: 'accepted' },
      { $set: { status: 'open', accepted: null } },
    );
  }

  // ---------------------------------------------------------------------------------------------------------- conta

  /** Refaz a conta com o que se sabe agora: a hora, a rotina, a Energia do check-in e as tarefas ainda abertas. */
  private async compute(userId: string, plan: StoredPlan, nowMinute: number) {
    const [morning, { windows }, open] = await Promise.all([
      this.morningOf(userId, plan.day, nowMinute),
      this.routine.budget(userId, plan.day),
      this.tasks.find({
        ids: plan.input.candidates.map(({ id }) => id),
        concluded: false,
        done: false,
        shelved: false,
      }),
    ]);
    const names = new Map(open.map(({ id, name }) => [id, name]));
    const input: NightPlanInput = {
      ...plan.input,
      windows,
      candidates: plan.input.candidates.flatMap((item) =>
        names.has(item.id) ? [{ ...item, name: names.get(item.id)! }] : [],
      ),
    };
    const pick = (skipped: string[]) => pickFocuses(input, morning, new Set(skipped));
    const picked = pick(plan.skipped);
    const focuses = describe(input, plan.wording, picked).map((focus) => ({
      ...focus,
      canSwap: pick([...plan.skipped, focus.id]).length >= picked.length,
    }));
    return { input, morning, picked, focuses, first: pick([]) };
  }

  private async morningOf(userId: string, day: string, nowMinute: number): Promise<Morning> {
    const settings = ((await this.settings.getSettings(userId).catch(() => null)) ?? {}) as GameSettings;
    const [energy, factor] = await Promise.all([
      this.dayEnergy.view(userId, settings),
      this.dayPlan.factorOn(userId, day),
    ]);
    return { nowMinute, factor, energy: energy.day === day ? energy.level : null };
  }

  private planOf(userId: string, day: string) {
    return this.plans.findOne({ userId: { $eq: userId }, day: { $eq: day } }).lean();
  }

  private async tzOf(userId: string): Promise<number> {
    return normalizeTzOffset((await this.ledger.getState(userId)).tzOffsetMinutes);
  }
}

type StoredPlan = NonNullable<Awaited<ReturnType<NightPlanService['planOf']>>>;
