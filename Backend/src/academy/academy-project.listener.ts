import { Injectable } from '@nestjs/common';
import {
  DomainEvents,
  OnDomainEvent,
  idText,
  type ProjectDeletedEvent,
  type StudySessionLoggedEvent,
  type TaskCompletedEvent,
  type TaskReopenedEvent,
} from '../shared/events';
import { AcademyProjectProgressService } from './academy-project-progress.service';
import { AcademyService } from './academy.service';

/** A trilha acompanha o projeto de estudo. Tudo aqui lê a situação de agora, então repetir não muda o resultado. */
@Injectable()
export class AcademyProjectListener {
  constructor(
    private readonly academy: AcademyService,
    private readonly progress: AcademyProjectProgressService,
  ) {}

  @OnDomainEvent(DomainEvents.TaskCompleted, { retry: true })
  async onTaskCompleted(event: TaskCompletedEvent): Promise<void> {
    await this.progress.onTaskChanged(idText(event.task?._id));
  }

  @OnDomainEvent(DomainEvents.TaskReopened, { retry: true })
  async onTaskReopened(event: TaskReopenedEvent): Promise<void> {
    await this.progress.onTaskChanged(idText(event.task?._id));
  }

  @OnDomainEvent(DomainEvents.StudySessionLogged, { retry: true })
  async onStudySession(event: StudySessionLoggedEvent): Promise<void> {
    if (event.session) await this.progress.countSession(event.userId, event.session);
  }

  @OnDomainEvent(DomainEvents.ProjectDeleted, { retry: true })
  async onProjectDeleted(event: ProjectDeletedEvent): Promise<void> {
    await this.academy.releaseProject(event.projectId);
  }
}
