import { DomainEvent } from './domain-event';

export interface StudySessionSummary {
  sessionId: string;
  trackId: string;
  trackTitle: string;
  projectId: string | null;
  moduleId: string;
  moduleTitle: string;
  startedAt: Date;
  endedAt: Date;
  durationMinutes: number;
}

/** `study.session_logged`: sessão de estudo concluída na Academia dos Sábios (Fase 18, Fatia 4, ADR-024). */
export class StudySessionLoggedEvent extends DomainEvent {
  constructor(
    userId: string,
    readonly session: StudySessionSummary,
  ) {
    super(userId);
  }
}
