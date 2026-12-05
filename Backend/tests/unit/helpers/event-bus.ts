import { EventEmitterDomainEventBus, type DomainEventBus } from '@src/shared/events';

/**
 * Barramento de verdade sobre um emissor simulado: `publish` chama `emit` e `publishAndWait` chama `emitAsync`. Os
 * testes continuam conferindo `emitter.emit` como antes da Fase 7, e o nome e a classe do evento passam pelo catálogo.
 */
export function busOver(emitter: { emit: jest.Mock; emitAsync?: jest.Mock }): DomainEventBus {
  const target = { emitAsync: jest.fn().mockResolvedValue([]), ...emitter };
  return new EventEmitterDomainEventBus(target as never);
}
