import { Injectable } from '@nestjs/common';
import { DomainEvents, OnDomainEvent, type GithubActivityEvent } from '../../shared/events';
import { GithubProgressService } from '../services/github-progress.service';

@Injectable()
export class ProgressEventsListener {
  constructor(private readonly github: GithubProgressService) {}

  @OnDomainEvent(DomainEvents.GithubActivity)
  async onGithubActivity(event: GithubActivityEvent): Promise<void> {
    await this.github.handle(event.userId, event.activity);
  }
}
