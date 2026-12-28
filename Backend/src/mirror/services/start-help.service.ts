import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { EnergyReaderService } from '../../gamification/services/energy-reader.service';
import {
  activeRewardFlags,
  hasActiveRewardSignal,
  normalizeLearningReward,
  type LearningRewardConfig,
} from '../../settings/learning-reward';
import { isMuted } from '../../settings/muted-suggestions';
import { SettingsService } from '../../settings/settings.service';
import type { TaskRecord } from '../../tasks/domain/task.types';
import { TaskRepository } from '../../tasks/repositories/task.repository';
import { AVOIDANCE_WAYS, type Way } from '../rules/debrief.util';
import { startHelpView, type StartHelpChoice, type StartHelpView } from '../rules/start-help.util';
import {
  START_LEARNING,
  beatsFixed,
  leaderOf,
  orderWays,
  pickWay,
  rewardOf,
  scoresOf,
  signalCounts,
  startSituation,
  type RewardSignalsSummary,
  type StartAnswer,
  type StartPick,
  type WayScore,
} from '../rules/start-learning.util';
import { StartHelp } from '../schemas/start-help.schema';

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;

/** Na oferta vão os jeitos já em ordem, com o placar de cada um e o destaque, se houver. */
export type StartHelpFullView =
  | Exclude<StartHelpView, { status: 'hidden' | 'offer' }>
  | { status: 'hidden' }
  | { status: 'offer'; ways: WayScore[]; pick: StartPick | null };
export type StartHelpItem = StartHelpFullView & { taskId: string };

export interface StartScoreView {
  /** `off`: desligado; `learning`: ainda sem o que afirmar; `leading`: um se destaca; `fixed`: não superou a ordem fixa. */
  status: 'off' | 'learning' | 'leading' | 'fixed';
  answers: number;
  /** Quantas evidências ativas faltam para poder dizer qual ajuda mais. */
  missing: number;
  leader: Way | null;
  ways: WayScore[];
  /** Configuração ativa da função de recompensa e contagem dos sinais registrados (Fase 16, item 16). */
  reward: {
    config: LearningRewardConfig;
    signals: RewardSignalsSummary;
  };
}

type HelpRow = Pick<StartHelp, '_id' | 'taskId' | 'way' | 'helped' | 'postponeCount'>;

interface Learned {
  on: boolean;
  ways: Way[];
  answers: StartAnswer[];
  energy: number | null;
  rewardConfig: LearningRewardConfig;
  now: Date;
}

/** Ajuda para começar uma tarefa que vem sendo adiada (Fase 15B, item 18), e o que ela aprende (Fase 16, itens 16 e 19). */
@Injectable()
export class StartHelpService {
  constructor(
    @InjectModel(StartHelp.name) private readonly helps: Model<StartHelp>,
    private readonly tasks: TaskRepository,
    private readonly settings: SettingsService,
    private readonly energy: EnergyReaderService,
  ) {}

  /** As tarefas do mural que mostram a ajuda: uma leitura só, em vez de uma por folha. */
  async list(userId: string, now: Date = new Date()): Promise<StartHelpItem[]> {
    const open = await this.tasks.find({ concluded: false, shelved: false });
    const stuck = open.filter((task) => startHelpView(task, null).status === 'offer');
    if (!stuck.length) return [];
    const [helps, learned] = await Promise.all([
      this.helps
        .find({ userId: { $eq: userId }, taskId: { $in: stuck.map((task) => task.id) } })
        .sort({ chosenAt: 1, _id: 1 })
        .lean(),
      this.learned(userId, now),
    ]);
    const byTask = new Map<string, HelpRow[]>();
    for (const help of helps) byTask.set(help.taskId, [...(byTask.get(help.taskId) ?? []), help]);
    return stuck
      .map((task) => ({ taskId: task.id, ...this.viewOf(task, byTask.get(task.id) ?? [], learned) }))
      .filter((item) => item.status !== 'hidden');
  }

  async choose(
    userId: string,
    taskId: string,
    choice: StartHelpChoice,
    now: Date = new Date(),
  ): Promise<StartHelpFullView> {
    const { task, rows, learned } = await this.read(userId, taskId, now);
    const last = rows.at(-1);
    const view = startHelpView(task, last ?? null);
    if (view.status === 'hidden') throw new ConflictException('Esta tarefa não está pedindo ajuda.');
    const answer = choice === 'helped' || choice === 'not-helped';
    if (answer && view.status !== 'asking') {
      throw new ConflictException('Escolha primeiro um jeito de começar.');
    }
    if (answer) {
      await this.helps.updateOne({ _id: last!._id }, { $set: { helped: choice === 'helped' } });
    } else {
      await this.saveChoice(userId, taskId, task, rows, view, last, choice, learned, now);
    }
    const after = await this.read(userId, taskId, now);
    return this.viewOf(after.task, after.rows, after.learned);
  }

  async score(userId: string, now: Date = new Date()): Promise<StartScoreView> {
    const [settings, answers] = await Promise.all([
      this.settings.getSettings(userId),
      this.answers(userId, now),
    ]);
    const ways = waysFor(settings);
    const rewardConfig = normalizeLearningReward(settings.learningReward);
    const explicitWays = scoresOf(answers, ways);
    const totalExplicit = explicitWays.reduce((sum, score) => sum + score.total, 0);
    const activeCount = answers.filter((answer) => {
      if (!ways.includes(answer.way)) return false;
      const { success, failure } = rewardOf(answer, rewardConfig, now);
      return success + failure > 0;
    }).length;
    const leader = leaderOf(answers, ways, now, rewardConfig);
    let status: StartScoreView['status'] = leader ? 'leading' : 'learning';
    if (!beatsFixed(answers, ways, now, rewardConfig)) status = 'fixed';
    if (!isLearningOn(settings) || !hasActiveRewardSignal(rewardConfig)) status = 'off';
    return {
      status,
      answers: totalExplicit,
      missing: Math.max(0, START_LEARNING.minAnswers - activeCount),
      leader,
      ways: explicitWays,
      reward: {
        config: rewardConfig,
        signals: signalCounts(answers, ways, now),
      },
    };
  }

  /** Atualiza as feature flags e pesos da função de recompensa e devolve o placar recalculado. */
  async updateReward(
    userId: string,
    patch: Record<string, unknown>,
    now: Date = new Date(),
  ): Promise<StartScoreView> {
    await this.settings.updateSettings(userId, { learningReward: patch });
    return this.score(userId, now);
  }

  /** O aprendizado recomeça; o que ajudou continua contado no Espelho. */
  async forget(userId: string, now: Date = new Date()): Promise<StartScoreView> {
    // uma escolha ainda em andamento (sem resposta nem sinal) continua valendo quando for respondida
    await this.helps.updateMany(
      {
        userId: { $eq: userId },
        $or: [
          { helped: { $ne: null } },
          { completedSameDay: true },
          { postponedAgain: true },
          { dismissed: true },
        ],
      },
      { $set: { forgotten: true } },
    );
    return this.score(userId, now);
  }

  /** Registra conclusão no mesmo dia (até 24 h) após escolher um jeito para começar. */
  async recordTaskCompleted(userId: string, taskId: string, at: Date = new Date()): Promise<void> {
    await this.markRecentOutcome(
      userId,
      taskId,
      at,
      START_LEARNING.completeWindowHours,
      'completedSameDay',
    );
  }

  /** Registra novo adiamento (até 48 h) após escolher um jeito para começar. */
  async recordTaskPostponed(userId: string, taskId: string, at: Date = new Date()): Promise<void> {
    await this.markRecentOutcome(
      userId,
      taskId,
      at,
      START_LEARNING.postponeWindowHours,
      'postponedAgain',
    );
  }

  private async saveChoice(
    userId: string,
    taskId: string,
    task: TaskRecord,
    rows: readonly HelpRow[],
    view: StartHelpView,
    last: HelpRow | undefined,
    choice: StartHelpChoice,
    learned: Learned,
    now: Date,
  ): Promise<void> {
    // só um valor da lista fixa vai para o banco; `not-now` não está nela e dispensa a ajuda
    const way: Way | null = AVOIDANCE_WAYS.find((known) => known === choice) ?? null;
    // trocar de ideia antes de responder substitui a escolha; o que já teve resposta fica guardado
    const pending = view.status === 'asking' ? last!._id : null;
    const suggested =
      way === null && view.status === 'asking'
        ? last!.way
        : (this.pickFor(task, rows, learned)?.way ?? null);
    const next = {
      way,
      helped: null,
      postponeCount: task.postponeCount ?? 0,
      chosenAt: now,
      situation: startSituation(task, learned.energy),
      suggested,
      version: START_LEARNING.version,
      dismissed: way === null,
      rewardFlags: activeRewardFlags(learned.rewardConfig),
    };
    if (pending) await this.helps.updateOne({ _id: pending }, { $set: next });
    else await this.helps.create({ userId, taskId, ...next });
  }

  private async markRecentOutcome(
    userId: string,
    taskId: string,
    at: Date,
    windowHours: number,
    field: 'completedSameDay' | 'postponedAgain',
  ): Promise<void> {
    const earliest = new Date(at.getTime() - windowHours * HOUR_MS);
    const latest = await this.helps
      .findOne({
        userId: { $eq: userId },
        taskId: { $eq: taskId },
        way: { $ne: null },
        forgotten: { $ne: true },
        chosenAt: { $gte: earliest, $lte: at },
      })
      .sort({ chosenAt: -1, _id: -1 })
      .select('_id')
      .lean();
    if (!latest) return;
    await this.helps.updateOne({ _id: latest._id }, { $set: { [field]: true } });
  }

  private viewOf(task: TaskRecord, rows: readonly HelpRow[], learned: Learned): StartHelpFullView {
    const view = startHelpView(task, rows.at(-1) ?? null);
    if (view.status === 'asking') return view;
    if (view.status === 'hidden') return { status: 'hidden' };
    const pick = this.pickFor(task, rows, learned);
    const ways = orderWays(learned.ways, triedNow(task, rows), pick);
    return { status: 'offer', ways: scoresOf(learned.answers, ways), pick };
  }

  private pickFor(task: TaskRecord, rows: readonly HelpRow[], learned: Learned): StartPick | null {
    if (!learned.on) return null;
    const { answers, ways, energy, rewardConfig, now } = learned;
    const tried = triedNow(task, rows);
    return pickWay({
      answers,
      ways,
      tried,
      situation: startSituation(task, energy),
      // o destaque só muda quando a tarefa é adiada de novo ou um jeito não ajudou
      seed: `${task.id}:${task.postponeCount ?? 0}:${tried.length}`,
      now,
      rewardConfig,
    });
  }

  private async learned(userId: string, now: Date): Promise<Learned> {
    const settings = await this.settings.getSettings(userId);
    const rewardConfig = normalizeLearningReward(settings.learningReward);
    const on = isLearningOn(settings) && hasActiveRewardSignal(rewardConfig);
    const [answers, energy] = await Promise.all([
      on ? this.answers(userId, now) : [],
      this.energy.read(userId, now),
    ]);
    return {
      on,
      ways: waysFor(settings),
      answers,
      energy: energy.fallback ? null : energy.level,
      rewardConfig,
      now,
    };
  }

  private async answers(userId: string, now: Date): Promise<StartAnswer[]> {
    const rows = await this.helps
      .find({
        userId: { $eq: userId },
        forgotten: { $ne: true },
        chosenAt: { $gte: new Date(now.getTime() - START_LEARNING.windowDays * DAY_MS) },
      })
      .select('way suggested helped situation chosenAt completedSameDay postponedAgain dismissed')
      .lean();
    return rows.flatMap((row) => {
      const dismissed = Boolean(row.dismissed || (row.way === null && row.suggested));
      const attributed = row.way ?? (dismissed ? (row.suggested ?? null) : null);
      if (!attributed) return [];
      return [
        {
          way: attributed,
          helped: row.helped ?? null,
          situation: row.situation ?? 'usual',
          at: row.chosenAt,
          completedSameDay: Boolean(row.completedSameDay),
          postponedAgain: Boolean(row.postponedAgain),
          dismissed,
        },
      ];
    });
  }

  private async read(userId: string, taskId: string, now: Date) {
    const [task, rows, learned] = await Promise.all([
      this.tasks.findById(taskId),
      this.helps
        .find({ userId: { $eq: userId }, taskId: { $eq: taskId } })
        .sort({ chosenAt: 1, _id: 1 })
        .lean(),
      this.learned(userId, now),
    ]);
    if (!task) throw new NotFoundException('Tarefa não encontrada.');
    return { task, rows, learned };
  }
}

type AppSettings = Awaited<ReturnType<SettingsService['getSettings']>>;

const isLearningOn = (settings: AppSettings) =>
  !isMuted(settings, 'start-help') && !isMuted(settings, 'start-help-learning');

const waysFor = (settings: AppSettings): Way[] =>
  AVOIDANCE_WAYS.filter((way) => way !== 'woop' || settings.enabledModules?.woop !== false);

/** O que já não ajudou desde o último adiamento. */
const triedNow = (task: TaskRecord, rows: readonly HelpRow[]): Way[] =>
  rows.flatMap(({ way, helped, postponeCount }) =>
    way && helped === false && postponeCount === (task.postponeCount ?? 0) ? [way] : [],
  );
