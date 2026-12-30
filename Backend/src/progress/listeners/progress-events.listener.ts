import { Injectable } from '@nestjs/common';
import {
  DomainEvents,
  OnDomainEvent,
  type GithubActivityEvent,
  type StudySessionLoggedEvent,
} from '../../shared/events';
import { GithubProgressService } from '../services/github-progress.service';
import { StudyProgressService } from '../services/study-progress.service';

@Injectable()
export class ProgressEventsListener {
  constructor(
    private readonly github: GithubProgressService,
    private readonly study: StudyProgressService,
  ) {}

  @OnDomainEvent(DomainEvents.GithubActivity)
  async onGithubActivity(event: GithubActivityEvent): Promise<void> {
    await this.github.handle(event.userId, event.activity);
  }

  @OnDomainEvent(DomainEvents.StudySessionLogged)
  async onStudySessionLogged(event: StudySessionLoggedEvent): Promise<void> {
    await this.study.handle(event.userId, event.session);
  }
}
