import { Injectable, Optional } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { DomainEventMap, DomainEventName } from './catalog';
import { RedisEventRelay } from './redis-event-relay';

/**
 * Barramento de eventos de domínio (Fase 7, item 1). Os serviços publicam por aqui, nunca pelo `EventEmitter2`
 * direto: o nome e a classe do evento são checados pelo catálogo.
 *
 * - `publish`: avisa e segue. Os ouvintes rodam depois e uma falha deles não volta para quem publicou.
 * - `publishAndWait`: espera os ouvintes declarados com `async: false` (os outros seguem rodando depois). Para quando a
 *   resposta HTTP precisa do efeito, como a próxima ocorrência do hábito ou o projeto arquivado pelo ciclo.
 */
export abstract class DomainEventBus {
  abstract publish<K extends DomainEventName>(name: K, event: DomainEventMap[K]): void;
  abstract publishAndWait<K extends DomainEventName>(name: K, event: DomainEventMap[K]): Promise<void>;
}

/** O barramento sobre o `EventEmitter2`, dentro do processo, com repasse opcional ao Redis. */
@Injectable()
export class EventEmitterDomainEventBus extends DomainEventBus {
  constructor(
    private readonly emitter: EventEmitter2,
    @Optional() private readonly relay?: RedisEventRelay,
  ) {
    super();
  }

  publish<K extends DomainEventName>(name: K, event: DomainEventMap[K]): void {
    this.emitter.emit(name, event);
    this.relay?.forward(name, event);
  }

  async publishAndWait<K extends DomainEventName>(name: K, event: DomainEventMap[K]): Promise<void> {
    await this.emitter.emitAsync(name, event);
    this.relay?.forward(name, event);
  }
}
