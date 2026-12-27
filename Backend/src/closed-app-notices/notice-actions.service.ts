import { GoneException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { createHash, randomBytes } from 'node:crypto';
import { Model } from 'mongoose';
import { normalizeTzOffset } from '../gamification/rules/game-days.util';
import { GameLedgerService } from '../gamification/services/game-ledger.service';
import { InterventionEngineService } from '../monitoring/services/intervention-engine.service';
import { RecoveryService } from '../recovery/recovery.service';
import { AnchorService } from '../routine/anchor.service';
import { JobQueue } from '../shared/jobs/job-queue.service';
import { TaskRepository } from '../tasks/repositories/task.repository';
import { TasksCompletionService } from '../tasks/services/workflow';
import type { NoticeAction } from './notice-actions.dto';
import { ANCHOR_JOB } from './notice-jobs';
import { NoticeKey } from './notice-key.schema';

export const LATER_MINUTES = 10;
const KEY_MS = 24 * 60 * 60_000;

const hashOf = (key: string) => createHash('sha256').update(key).digest('hex');
const answered = () => new GoneException('Este aviso já foi respondido ou não vale mais.');

export interface NoticeAbout {
  subject: NoticeKey['subject'];
  refId: string;
  day?: string;
}

/** O que os botões "Concluí" e "Mais 10 min" de um aviso fazem, sem abrir o app (Fase 17, item 31). */
@Injectable()
export class NoticeActionsService {
  constructor(
    private readonly tasks: TaskRepository,
    private readonly completion: TasksCompletionService,
    private readonly interventions: InterventionEngineService,
    private readonly recovery: RecoveryService,
    private readonly anchors: AnchorService,
    private readonly ledger: GameLedgerService,
    private readonly queue: JobQueue,
    @InjectModel(NoticeKey.name) private readonly keys: Model<NoticeKey>,
  ) {}

  /** A chave que vai no aviso. */
  async issue(userId: string, about: NoticeAbout, now: Date = new Date()): Promise<string> {
    const key = randomBytes(32).toString('base64url');
    const expireAt = new Date(now.getTime() + KEY_MS);
    await this.keys.create({ ...about, userId, hash: hashOf(key), expireAt });
    return key;
  }

  /** Um botão do aviso. A chave some ao ser usada, também quando o assunto já mudou. */
  async act(key: string, action: NoticeAction, now: Date = new Date()): Promise<void> {
    const used = await this.keys.findOneAndDelete({ hash: hashOf(key), expireAt: { $gt: now } }).lean();
    if (!used) throw answered();
    const { subject, userId, refId, day } = used;
    if (subject === 'task') return this.concludeTask(refId);
    if (subject === 'intervention') return this.answerIntervention(userId, refId, action);
    return this.answerAnchor(userId, refId, day!, action, now);
  }

  private async concludeTask(id: string): Promise<void> {
    const task = await this.tasks.findById(id);
    if (!task) throw answered();
    if (!task.isConcluded) await this.completion.markAsConcluded(task.id);
  }

  private async answerIntervention(userId: string, id: string, action: NoticeAction): Promise<void> {
    const item = await this.interventions.findOne(userId, id);
    if (item?.status !== 'pending') throw answered();
    if (action === 'done') await this.interventions.updateStatus(userId, id, 'accepted');
    // a pausa do foco adia todas as abertas dela, como o botão do app
    else if (item.triggerType === 'ultradian-break') {
      await this.recovery.breakAnswer(userId, '', 'snooze');
    } else await this.interventions.snooze(userId, id, LATER_MINUTES);
  }

  private async answerAnchor(
    userId: string,
    blockId: string,
    day: string,
    action: NoticeAction,
    now: Date,
  ): Promise<void> {
    if (action === 'later') {
      const at = new Date(now.getTime() + LATER_MINUTES * 60_000);
      const payload = { userId, day, blockId, again: true };
      await this.queue.add(ANCHOR_JOB, `${userId}:${day}:${blockId}:${now.getTime()}`, payload, at);
      return;
    }
    const tz = normalizeTzOffset((await this.ledger.getState(userId)).tzOffsetMinutes);
    await this.anchors.complete(userId, { blockId, day, tzOffsetMinutes: tz }, now);
  }
}
