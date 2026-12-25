import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { envString } from '../../config/env';
import { deadlineDay, localDayKey, normalizeTzOffset } from '../../gamification/rules/game-days.util';
import { resolveCharacterClass } from '../../gamification/rules/character-classes';
import { clampSanity } from '../../gamification/rules/sanity-rules.util';
import { tasksOnBoard } from '../../gamification/services/tasks-on-board';
import { GameLedgerService } from '../../gamification/services/game-ledger.service';
import { VitalLogService } from '../../gamification/services/vital-log.service';
import { PushService } from '../../notifications-push/push.service';
import { ProjectRepository } from '../../projects/repositories/project.repository';
import { SettingsService } from '../../settings/settings.service';
import { AbsenceCalendar } from '../../shared/absence/absence-calendar.service';
import { DEFAULT_USER_ID } from '../../shared/user/default-user';
import { TaskRepository } from '../../tasks/repositories/task.repository';
import { computeThreatLevel } from '../rules/threat-roguelite.util';
import { RogueliteService } from './roguelite.service';

export interface ThreatScanSummary {
  scanned: number;
  furiousTasks: Array<{ taskId: string; name: string; threatLevel: number; sanityDrain: number }>;
  drainedSanity: number;
  alertsSent: number;
}

const NOTHING: ThreatScanSummary = {
  scanned: 0,
  furiousTasks: [],
  drainedSanity: 0,
  alertsSent: 0,
};

const ONE_HOUR_MS = 60 * 60 * 1000;

/** Quanto do dreno de Sanidade chega em cada classe. */
function classDrainFactorOf(classId: unknown): number {
  const { id } = resolveCharacterClass(classId);
  if (id === 'guardian') return 0.6;
  return id === 'rogue' ? 0.75 : 1;
}

@Injectable()
export class ThreatScannerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ThreatScannerService.name);
  private intervalHandle: ReturnType<typeof setInterval> | null = null;

  constructor(
    private readonly tasks: TaskRepository,
    private readonly projects: ProjectRepository,
    private readonly ledger: GameLedgerService,
    private readonly settingsService: SettingsService,
    private readonly push: PushService,
    private readonly absences: AbsenceCalendar,
    private readonly roguelite?: RogueliteService,
    private readonly vitals?: VitalLogService,
  ) {}

  onModuleInit(): void {
    if (envString('NODE_ENV') === 'test') return;
    this.intervalHandle = setInterval(() => {
      void this.scanNow(DEFAULT_USER_ID).catch((err) => {
        this.logger.warn(`Threat scan error: ${err instanceof Error ? err.message : String(err)}`);
      });
    }, ONE_HOUR_MS);
  }

  onModuleDestroy(): void {
    if (this.intervalHandle) {
      clearInterval(this.intervalHandle);
      this.intervalHandle = null;
    }
  }

  async scanNow(userId: string = DEFAULT_USER_ID, now: Date = new Date()): Promise<ThreatScanSummary> {
    const settings = await this.settingsService.getSettings(userId).catch(() => null);
    if (settings?.gamificationEnabled === false || settings?.gamificationPaused === true) {
      return NOTHING;
    }
    const state = await this.ledger.getState(userId);
    const tz = normalizeTzOffset(state.tzOffsetMinutes);
    const dayKey = localDayKey(now, tz);
    const away = await this.absences.away(userId);
    if (away.has(dayKey)) return NOTHING;
    /** O prazo que caiu numa ausência vale até o fim do primeiro dia de volta. */
    const dueOf = (deadline: Date): Date => {
      const day = deadlineDay(deadline, tz);
      const due = day && away.dueOn(day);
      return due === day ? deadline : new Date(Date.parse(`${due}T23:59:00.000Z`) + tz * 60_000);
    };

    const openTasks = await tasksOnBoard(
      (await this.tasks.find({})).filter((t) => t.status !== 'done'),
      this.projects,
    );

    const canDrain = !settings?.gentleMode && settings?.penaltiesEnabled !== false;
    const classDrainFactor = classDrainFactorOf(state.extra?.classId);

    const furiousTasks: ThreatScanSummary['furiousTasks'] = [];
    let drainedSanity = 0;
    let alertsSent = 0;
    // alertas que o silêncio noturno segurou: tentam de novo na próxima varredura
    const pendingBefore = Array.isArray(state.extra?.threatPendingPush)
      ? (state.extra.threatPendingPush as string[])
      : [];
    const pending = new Set(pendingBefore);
    const furiousCount = openTasks.filter(
      (t) => t.kind !== 'upkeep' && t.deadline && computeThreatLevel(dueOf(t.deadline), now).inFury,
    ).length;

    for (const task of openTasks) {
      if (task.kind === 'upkeep' || !task.deadline) continue;
      const threat = computeThreatLevel(dueOf(task.deadline), now);
      if (!threat.inFury) continue;

      const effectiveDrain =
        canDrain && threat.sanityDrain > 0
          ? Math.max(1, Math.round(threat.sanityDrain * classDrainFactor))
          : 0;

      furiousTasks.push({
        taskId: task._id,
        name: task.name,
        threatLevel: threat.threatLevel,
        sanityDrain: effectiveDrain,
      });

      const idempotencyKey = `threat:${userId}:${task._id}:${dayKey}`;
      if (canDrain && effectiveDrain > 0) {
        const res = await this.ledger.record({
          userId,
          kind: 'hp-change',
          deltas: { hp: 0 },
          idempotencyKey,
          dayKey,
          occurredAt: now,
          source: { event: 'threat.scanner', refId: task._id },
          explanation: [
            `Ameaça (${threat.threatLevel}×) em "${task.name}": -${effectiveDrain} Sanidade.`,
          ],
        });

        if (res) {
          const latest = await this.ledger.getState(userId);
          const currentSanity = clampSanity(latest.extra?.sanity);
          const nextSanity = clampSanity(currentSanity - effectiveDrain);
          await this.ledger.setExtra(userId, { sanity: nextSanity });
          if (nextSanity !== currentSanity) {
            const change = {
              userId,
              vital: 'sanity',
              delta: nextSanity - currentSanity,
              value: nextSanity,
              source: 'app',
              cause: 'deadline',
              causeKey: idempotencyKey,
              occurredAt: now,
            } as const;
            await this.vitals?.record(change);
            this.vitals?.announce(change);
          }
          drainedSanity += effectiveDrain;
        }

        if (res || pending.has(idempotencyKey)) {
          const pushRes = await this.push.sendPush(
            userId,
            {
              title: 'O Golem está em fúria! Defenda-se!',
              body: `"${task.name}" vence em menos de 24h (Threat ${threat.threatLevel}×).`,
              tag: `threat-${task._id}`,
              data: { taskId: task._id, url: '/' },
              // a mesma `tag` para todas: fica um aviso só, com a contagem
              discreet: {
                body:
                  furiousCount === 1
                    ? '1 missão vence em menos de 24h.'
                    : `${furiousCount} missões vencem em menos de 24h.`,
                tag: 'threat',
              },
            },
            now,
          );
          if (pushRes.sent > 0) alertsSent += 1;
          if (pushRes.deferred) pending.add(idempotencyKey);
          else pending.delete(idempotencyKey);
        }
      }
    }

    // só os de hoje continuam valendo
    const stillPending = [...pending].filter((key) => key.endsWith(`:${dayKey}`));
    if (stillPending.join() !== pendingBefore.join()) {
      await this.ledger.setExtra(userId, { threatPendingPush: stillPending });
    }
    if (drainedSanity > 0) await this.roguelite?.evaluateAndRetreat(userId, now);

    return {
      scanned: openTasks.length,
      furiousTasks,
      drainedSanity,
      alertsSent,
    };
  }
}
