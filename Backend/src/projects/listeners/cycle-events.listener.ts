import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import type { ProjectDocument } from '../schemas/project.schema';
import {
  DomainEvents,
  OnDomainEvent,
  type CycleClosedEvent,
  type CycleReopenedEvent,
} from '../../shared/events';

const ARCHIVED = 'archived';

/**
 * Encerrar o ciclo de um projeto no jogo sempre o arquiva (P-05, decisão de 05/12/2026): o projeto vai para
 * "Arquivado" e as tarefas abertas dele saem do mural (o mural esconde as tarefas de projeto arquivado). Reabrir o
 * ciclo devolve a situação de antes. As tarefas não são alteradas, então nada se perde.
 *
 * Com `async: false`: o `CyclesService` espera estes ouvintes (`publishAndWait`), para a tela já receber o projeto
 * arquivado. Uma falha fica em `event_failures` e não desfaz o ciclo. Reprocessar é seguro: as duas operações
 * conferem o estado antes de mudar.
 */
@Injectable()
export class CycleEventsListener {
  constructor(@InjectModel('Project') private readonly projects: Model<ProjectDocument>) {}

  @OnDomainEvent(DomainEvents.CycleClosed, { async: false })
  async onCycleClosed(event: CycleClosedEvent): Promise<void> {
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
  }

  @OnDomainEvent(DomainEvents.CycleReopened, { async: false })
  async onCycleReopened(event: CycleReopenedEvent): Promise<void> {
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
  }
}
