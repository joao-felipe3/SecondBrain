import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { OnEvent } from '@nestjs/event-emitter';
import { Model } from 'mongoose';
import type { ProjectDocument } from '../schemas/project.schema';
import type { CycleClosedEvent, CycleReopenedEvent } from '../../gamification/events/game.events';

const ARCHIVED = 'archived';

/**
 * Encerrar o ciclo de um projeto no jogo sempre o arquiva (P-05, decisão de 05/12/2026): o projeto vai para
 * "Arquivado" e as tarefas abertas dele saem do mural (o mural esconde as tarefas de projeto arquivado). Reabrir o
 * ciclo devolve a situação de antes. As tarefas não são alteradas, então nada se perde.
 *
 * Sem `async: true`: o `CyclesService` espera estes ouvintes (`emitAsync`), para a tela já receber o projeto
 * arquivado.
 */
@Injectable()
export class CycleEventsListener {
  private readonly logger = new Logger(CycleEventsListener.name);

  constructor(@InjectModel('Project') private readonly projects: Model<ProjectDocument>) {}

  @OnEvent('cycle.closed')
  async onCycleClosed(event: CycleClosedEvent): Promise<void> {
    try {
      const project = await this.projects
        .findById(event.projectId)
        .select({ status: 1 })
        .lean<{ status?: string }>();
      // já arquivado à mão: não há o que devolver depois
      if (!project || project.status === ARCHIVED) return;
      const previousStatus = project.status || 'in-progress';
      await this.projects.updateOne(
        { _id: event.projectId, status: project.status },
        { $set: { status: ARCHIVED, archivedByCycle: { cycleId: event.cycleId, previousStatus } } },
      );
    } catch (error) {
      this.logger.error(
        `Falha ao arquivar o projeto ${event.projectId} do ciclo ${event.cycleId}`,
        error,
      );
    }
  }

  @OnEvent('cycle.reopened')
  async onCycleReopened(event: CycleReopenedEvent): Promise<void> {
    try {
      const project = await this.projects
        .findById(event.projectId)
        .select({ status: 1, archivedByCycle: 1 })
        .lean<{
          status?: string;
          archivedByCycle?: { cycleId: string; previousStatus: string } | null;
        }>();
      const mark = project?.archivedByCycle;
      if (!project || !mark || mark.cycleId !== event.cycleId) return;
      // se o usuário já mudou a situação à mão depois do encerramento, ela fica; só some a marca
      await this.projects.updateOne(
        { _id: event.projectId },
        project.status === ARCHIVED
          ? { $set: { status: mark.previousStatus }, $unset: { archivedByCycle: 1 } }
          : { $unset: { archivedByCycle: 1 } },
      );
    } catch (error) {
      this.logger.error(
        `Falha ao desarquivar o projeto ${event.projectId} do ciclo ${event.cycleId}`,
        error,
      );
    }
  }
}
