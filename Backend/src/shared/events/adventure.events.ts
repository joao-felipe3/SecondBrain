import { DomainEvent } from './domain-event';

// Evento da aventura (Fase 10). Quem escuta: o Salão de Crônicas.

export interface RegionEnding {
  region: string;
  endingId: string;
  title: string;
  relic: string;
  /** o epílogo já em texto corrido */
  story: string;
}

/** `adventure.region_finished`: o último foco de uma região fechou um dos finais. */
export class AdventureRegionFinishedEvent extends DomainEvent {
  constructor(
    userId: string,
    readonly ending: RegionEnding,
  ) {
    super(userId);
  }
}
