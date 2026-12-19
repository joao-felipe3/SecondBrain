import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { ConsistencyService } from '../../gamification/services/consistency.service';
import { SettingsService } from '../../settings/settings.service';
import { DEFAULT_USER_ID } from '../../shared/user/default-user';
import { TaskRepository } from '../../tasks/repositories/task.repository';
import { ApplyFreshStartDto, DismissFreshStartDto } from '../dto/cognitive.dto';
import { FreshStartLog, type FreshStartMilestoneType } from '../schemas/fresh-start-log.schema';

const FIXED_HOLIDAYS_MMDD = new Set([
  '01-01',
  '04-21',
  '05-01',
  '09-07',
  '10-12',
  '11-02',
  '11-15',
  '11-20',
  '12-25',
]);

function toLocalDayKey(now: Date, tzOffsetMinutes?: number): string {
  const safeOffset = Number.isFinite(Number(tzOffsetMinutes))
    ? Math.max(-840, Math.min(840, Math.trunc(Number(tzOffsetMinutes))))
    : 0;
  return new Date(now.getTime() - safeOffset * 60_000).toISOString().slice(0, 10);
}

function shiftDayKey(dayKey: string, deltaDays: number): string {
  const [y, m, d] = dayKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays, 12, 0, 0));
  return dt.toISOString().slice(0, 10);
}

export function detectFreshStartMilestone(
  dayKey: string,
): { type: Exclude<FreshStartMilestoneType, 'manual' | 'comeback'>; label: string } | null {
  if (dayKey.endsWith('-01')) {
    return { type: 'month-start', label: '1º do Mês — Novo Ciclo' };
  }
  const prevMmDd = shiftDayKey(dayKey, -1).slice(5);
  if (FIXED_HOLIDAYS_MMDD.has(prevMmDd)) {
    return { type: 'post-holiday', label: 'Retorno Pós-Feriado' };
  }
  const [y, m, d] = dayKey.split('-').map(Number);
  const weekday = new Date(Date.UTC(y, m - 1, d, 12, 0, 0)).getUTCDay();
  if (weekday === 1) {
    return { type: 'monday', label: 'Marco de Segunda-Feira' };
  }
  return null;
}

@Injectable()
export class FreshStartService {
  constructor(
    @InjectModel(FreshStartLog.name)
    private readonly logModel: Model<FreshStartLog>,
    private readonly tasks: TaskRepository,
    private readonly settingsService: SettingsService,
    private readonly consistencyService: ConsistencyService,
  ) {}

  async getStatus(userId: string, tzOffsetMinutes?: number, now: Date = new Date()) {
    const dayKey = toLocalDayKey(now, tzOffsetMinutes);
    const [settings, todayLog, openTasks] = await Promise.all([
      this.settingsService.getSettings(userId),
      this.logModel.findOne({ userId, dayKey }).lean().exec(),
      this.tasks.find(
        { concluded: false, shelved: false },
        {
          sort: [
            ['deadline', 1],
            ['priority', -1],
          ],
        },
      ),
    ]);

    const ownedTasks = openTasks.filter((t) => (t.userId ?? DEFAULT_USER_ID) === userId);
    const staleCutoff = shiftDayKey(dayKey, -3);

    const staleTasks = ownedTasks
      .filter((t) => {
        const deadlineStr = t.deadline ? new Date(t.deadline).toISOString().slice(0, 10) : null;
        return (
          Boolean(t.late) ||
          (t.postponeCount ?? 0) >= 2 ||
          (deadlineStr !== null && deadlineStr < staleCutoff)
        );
      })
      .slice(0, 20)
      .map((t) => ({
        id: String(t.id || t._id),
        name: t.name,
        status: t.status || 'todo',
        late: Boolean(t.late),
        postponeCount: t.postponeCount ?? 0,
      }));

    const focusCandidates = [...ownedTasks]
      .sort((a, b) => {
        const doingDiff = (b.status === 'doing' ? 1 : 0) - (a.status === 'doing' ? 1 : 0);
        if (doingDiff !== 0) return doingDiff;
        return Number(b.priority ?? 0) - Number(a.priority ?? 0);
      })
      .slice(0, 15)
      .map((t) => ({
        id: String(t.id || t._id),
        name: t.name,
        status: t.status || 'todo',
        priority: Number(t.priority ?? 2),
      }));

    const milestone = detectFreshStartMilestone(dayKey);
    const moduleEnabled = settings.enabledModules?.freshStart !== false;

    return {
      dayKey,
      detected: Boolean(milestone && moduleEnabled && !todayLog),
      alreadyHandledToday: Boolean(todayLog),
      handledStatus: todayLog?.status ?? null,
      milestoneType: milestone?.type ?? null,
      milestoneLabel: milestone?.label ?? null,
      staleTasks,
      focusCandidates,
    };
  }

  async dismiss(userId: string, dto: DismissFreshStartDto, now: Date = new Date()) {
    const dayKey = toLocalDayKey(now, dto.tzOffsetMinutes);
    const milestone = detectFreshStartMilestone(dayKey);
    const milestoneType =
      (dto.milestoneType as FreshStartMilestoneType | undefined) || milestone?.type || 'manual';

    return this.logModel
      .findOneAndUpdate(
        { userId, dayKey },
        {
          $set: {
            status: 'dismissed',
            milestoneType,
          },
          $setOnInsert: {
            userId,
            dayKey,
            archivedTaskIds: [],
            focusTaskIds: [],
            gentleResetApplied: false,
          },
        },
        { upsert: true, returnDocument: 'after' },
      )
      .lean()
      .exec();
  }

  async apply(userId: string, dto: ApplyFreshStartDto, now: Date = new Date()) {
    const focusIds = [
      ...new Set((dto.focusTaskIds ?? []).map((id) => String(id).trim()).filter(Boolean)),
    ];
    if (focusIds.length > 3) {
      throw new BadRequestException('Escolha no máximo 3 focos principais.');
    }

    const dayKey = toLocalDayKey(now, dto.tzOffsetMinutes);
    const milestone = detectFreshStartMilestone(dayKey);
    const milestoneType = dto.milestoneType || milestone?.type || 'manual';

    const archiveIds = [
      ...new Set((dto.archiveTaskIds ?? []).map((id) => String(id).trim()).filter(Boolean)),
    ].filter((id) => !focusIds.includes(id));

    const allIds = [...new Set([...archiveIds, ...focusIds])];
    const ownedMap = new Map<string, boolean>();
    if (allIds.length > 0) {
      const found = await this.tasks.find({ ids: allIds });
      for (const task of found) {
        if ((task.userId ?? DEFAULT_USER_ID) === userId) {
          ownedMap.set(String(task.id || task._id), true);
        }
      }
    }

    const ownedArchiveIds = archiveIds.filter((id) => ownedMap.has(id));
    const ownedFocusIds = focusIds.filter((id) => ownedMap.has(id));

    if (ownedArchiveIds.length > 0) {
      await this.tasks.updateMany(
        { ids: ownedArchiveIds },
        { shelf: 'archived', shelvedDay: dayKey, late: false },
      );
    }

    if (ownedFocusIds.length > 0) {
      await this.tasks.updateEach(
        ownedFocusIds.map((id, idx) => ({
          id,
          patch: {
            priority: 4,
            late: false,
            status: idx === 0 ? 'doing' : 'todo',
          },
        })),
      );
    }

    const enableGentleLoop = dto.enableGentleLoop !== false;
    if (enableGentleLoop) {
      await this.consistencyService.startSmallWins(userId, 48, now);
    }

    const log = await this.logModel
      .findOneAndUpdate(
        { userId, dayKey },
        {
          $set: {
            status: 'applied',
            milestoneType,
            archivedTaskIds: ownedArchiveIds,
            focusTaskIds: ownedFocusIds,
            gentleResetApplied: enableGentleLoop,
          },
          $setOnInsert: { userId, dayKey },
        },
        { upsert: true, returnDocument: 'after' },
      )
      .lean()
      .exec();

    return {
      log,
      archivedCount: ownedArchiveIds.length,
      focusCount: ownedFocusIds.length,
      gentleResetApplied: enableGentleLoop,
    };
  }
}
