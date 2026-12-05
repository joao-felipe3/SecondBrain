import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import type { TaskDocument } from '../../tasks/schemas/task.schema';
import { PomodoroSession } from '../../pomodoro/pomodoro-session.schema';
import { GameCycle, CYCLE_TEXT_MAX } from '../schemas/game-cycle.schema';
import { GameLedgerEntry } from '../schemas/game-ledger.schema';
import { GameLedgerService } from './game-ledger.service';
import { CharacterService } from './character.service';
import { buildLegacyReport } from '../rules/legacy-report.util';
import { localDayKey, normalizeTzOffset } from '../rules/game-days.util';
import { CycleClosedEvent, CycleReopenedEvent, DomainEventBus, DomainEvents } from '../../shared/events';

export interface CloseCycleInput {
  decisions?: string;
  causes?: string;
  learnings?: string;
  /** Manter o XP do projeto (padrão: sim). */
  keepProgress?: boolean;
}

/**
 * Ciclos (itens 13 a 15): encerrar um projeto que não deu certo, por decisão do usuário, com relatório de legado.
 * Só lê o projeto, as tarefas e as sessões. XP e conquistas ficam, a não ser que o usuário escolha não manter o XP do
 * projeto; reabrir devolve o que saiu. Encerrar sempre arquiva o projeto (P-05), mas quem arquiva é o módulo de
 * projetos, que ouve `cycle.closed` e `cycle.reopened`.
 */
@Injectable()
export class CyclesService {
  private readonly logger = new Logger(CyclesService.name);

  constructor(
    @InjectModel(GameCycle.name) private readonly cycles: Model<GameCycle>,
    @InjectModel('Project') private readonly projects: Model<{ name: string }>,
    @InjectModel('Task') private readonly tasks: Model<TaskDocument>,
    @InjectModel(PomodoroSession.name) private readonly sessions: Model<PomodoroSession>,
    @InjectModel(GameLedgerEntry.name) private readonly ledgerEntries: Model<GameLedgerEntry>,
    private readonly ledger: GameLedgerService,
    private readonly character: CharacterService,
    private readonly events: DomainEventBus,
  ) {}

  /**
   * Avisa o resto do app e espera os ouvintes (o projeto já volta arquivado na resposta). Uma falha deles não desfaz
   * o ciclo: fica no log.
   */
  private async announce<K extends typeof DomainEvents.CycleClosed | typeof DomainEvents.CycleReopened>(
    name: K,
    event: K extends typeof DomainEvents.CycleClosed ? CycleClosedEvent : CycleReopenedEvent,
  ) {
    try {
      await this.events.publishAndWait(name, event as never);
    } catch (error) {
      this.logger.error(`Falha ao avisar ${name} do ciclo ${event.cycleId}`, error as Error);
    }
  }

  list(userId: string, projectId?: string) {
    return this.cycles
      .find({ userId, ...(projectId ? { projectId: String(projectId) } : {}) })
      .sort({ closedAt: -1, number: -1 })
      .lean();
  }

  /** XP que as tarefas do projeto renderam (lançamentos de conclusão, com bônus incluídos). */
  private async xpFromTasks(userId: string, taskIds: string[]): Promise<number> {
    if (!taskIds.length) return 0;
    const rows = await this.ledgerEntries
      .find({ userId, kind: 'task-completed', 'source.refId': { $in: taskIds } })
      .select({ deltas: 1 })
      .lean();
    return rows.reduce((sum, row) => sum + (Number(row.deltas?.xp) || 0), 0);
  }

  async close(userId: string, projectId: string, input: CloseCycleInput = {}, now: Date = new Date()) {
    if (!Types.ObjectId.isValid(projectId)) throw new NotFoundException('Projeto não encontrado.');
    const project = await this.projects.findById(projectId).select({ name: 1 }).lean();
    if (!project) throw new NotFoundException('Projeto não encontrado.');
    if ((await this.character.status(userId)) === 'disabled') {
      throw new BadRequestException('A gamificação está desligada.');
    }
    if (await this.cycles.exists({ userId, projectId, status: 'closed' })) {
      throw new BadRequestException('O ciclo deste projeto já está encerrado.');
    }

    const tasks = (await this.tasks
      .find({ project: projectId })
      .select({ name: 1, isConcluded: 1, waveId: 1, statusUpdatedAt: 1 })
      .lean()) as unknown as Array<Record<string, unknown>>;
    const taskIds = tasks.map((t) => (t._id as { toString(): string }).toString());
    const sessions = taskIds.length
      ? await this.sessions
          .find({ taskId: { $in: taskIds }, kind: { $in: ['focus', 'sprint'] } })
          .select({ actualSeconds: 1 })
          .lean()
      : [];
    const keepProgress = input.keepProgress !== false;
    const xpEarned = await this.xpFromTasks(userId, taskIds);

    const legacy = buildLegacyReport(
      {
        projectName: String(project.name ?? ''),
        tasks: tasks,
        focusSeconds: sessions.reduce((sum, s) => sum + (Number(s.actualSeconds) || 0), 0),
        focusSessions: sessions.length,
        xpEarned,
        keepProgress,
        decisions: input.decisions,
        causes: input.causes,
        learnings: input.learnings,
      },
      CYCLE_TEXT_MAX,
    );
    const number = (await this.cycles.countDocuments({ userId, projectId })) + 1;
    const cycle = await this.cycles.create({
      userId,
      projectId,
      number,
      status: 'closed',
      keepProgress,
      legacy,
      closedAt: now,
    });

    // sem manter o progresso: o XP do projeto sai num ajuste (reversível ao reabrir)
    if (!keepProgress && xpEarned > 0) {
      await this.adjust(userId, String(cycle._id), -xpEarned, 'cycle.reset', now, [
        `Ciclo encerrado sem manter o XP: ${legacy.projectName}`,
      ]);
    }
    await this.announce(
      DomainEvents.CycleClosed,
      new CycleClosedEvent(userId, projectId, String(cycle._id)),
    );
    return cycle.toObject();
  }

  async reopen(userId: string, cycleId: string, now: Date = new Date()) {
    if (!Types.ObjectId.isValid(cycleId)) throw new NotFoundException('Ciclo não encontrado.');
    const cycle = await this.cycles.findOne({ _id: cycleId, userId });
    if (!cycle) throw new NotFoundException('Ciclo não encontrado.');
    if (cycle.status !== 'closed') throw new BadRequestException('Este ciclo já foi reaberto.');
    cycle.status = 'reopened';
    cycle.reopenedAt = now;
    await cycle.save();

    const reset = await this.ledgerEntries
      .findOne({ idempotencyKey: `cycle.reset:${String(cycle._id)}` })
      .lean();
    const removed = -(Number(reset?.deltas?.xp) || 0);
    if (removed > 0) {
      await this.adjust(userId, String(cycle._id), removed, 'cycle.restore', now, [
        `Ciclo reaberto: o XP de ${cycle.legacy.projectName} volta`,
      ]);
    }
    await this.announce(
      DomainEvents.CycleReopened,
      new CycleReopenedEvent(userId, String(cycle.projectId), String(cycle._id)),
    );
    return cycle.toObject();
  }

  private async adjust(
    userId: string,
    cycleId: string,
    xp: number,
    event: string,
    now: Date,
    explanation: string[],
  ) {
    const state = await this.ledger.getState(userId);
    await this.ledger.record({
      userId,
      kind: 'adjustment',
      deltas: { xp },
      idempotencyKey: `${event}:${cycleId}`,
      dayKey: localDayKey(now, normalizeTzOffset(state.tzOffsetMinutes)),
      occurredAt: now,
      source: { event, refId: cycleId },
      explanation,
    });
  }
}
