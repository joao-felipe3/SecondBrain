import { DomainEvent } from './domain-event';

export interface StudySessionSummary {
  sessionId: string;
  trackId: string;
  trackTitle: string;
  projectId: string | null;
  /** A trilha é de um projeto de estudo: o tempo entra sozinho no projeto, sem virar sugestão. */
  inProject: boolean;
  moduleId: string;
  moduleTitle: string;
  startedAt: Date;
  endedAt: Date;
  durationMinutes: number;
  /** O que o cronômetro rodou; zero quando o tempo foi só digitado. */
  timedSeconds: number;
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

/** `study.rewarded`: a sessão de estudo rendeu no jogo. Quem escuta: a Aventura. */
export class StudyRewardedEvent extends DomainEvent {
  constructor(
    userId: string,
    readonly sessionId: string,
  ) {
    super(userId);
  }
}
