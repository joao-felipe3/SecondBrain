import { Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import type { DomainEventMap, DomainEventName } from './catalog';

/** Um ouvinte de domínio registrado: dá para chamá-lo de novo, sozinho, no reprocessamento. */
export interface DomainListenerEntry {
  readonly eventName: DomainEventName;
  /** `Classe.método`, o nome gravado em `event_failures`. */
  readonly listenerId: string;
  /** A classe do ouvinte (o token do provider no Nest). */
  readonly listenerClass: abstract new (...args: never[]) => unknown;
  /** O método original, sem a proteção: no reprocessamento o erro precisa subir. */
  readonly handler: (event: unknown) => unknown;
}

/** Falha de um ouvinte, entregue a quem guarda (`EventFailuresService`). */
export interface ListenerFailure {
  readonly eventName: DomainEventName;
  readonly listenerId: string;
  readonly event: unknown;
  readonly error: unknown;
  readonly retry: boolean;
}

export type ListenerFailureSink = (failure: ListenerFailure) => Promise<void>;

const registry: DomainListenerEntry[] = [];
let failureSink: ListenerFailureSink | null = null;
const logger = new Logger('DomainEvents');

/** Todos os ouvintes declarados com `@OnDomainEvent` (carregados com as classes). */
export function domainListeners(): readonly DomainListenerEntry[] {
  return registry;
}

/** Quem guarda as falhas. Sem ninguém (testes de unidade), a falha só vai para o log. */
export function setListenerFailureSink(sink: ListenerFailureSink | null): void {
  failureSink = sink;
}

async function reportFailure(failure: ListenerFailure): Promise<void> {
  const reason = failure.error instanceof Error ? failure.error.message : String(failure.error);
  logger.error(`Ouvinte ${failure.listenerId} falhou em ${failure.eventName}: ${reason}`);
  if (!failureSink) return;
  try {
    await failureSink(failure);
  } catch (sinkError) {
    logger.error(`Não deu para guardar a falha de ${failure.listenerId}`, sinkError as Error);
  }
}

export interface OnDomainEventOptions {
  /**
   * Padrão `true`: roda depois, sem segurar quem publicou. `false` deixa `publishAndWait` esperar este ouvinte (use
   * quando a resposta HTTP depende do efeito, como a próxima ocorrência do hábito).
   */
  async?: boolean;
  /**
   * `true`: a falha é tentada de novo sozinha, pela fila em segundo plano (ADR-033). Só para quem pode repetir sem somar
   * duas vezes e ainda faz sentido algumas horas depois. Sem isto, a falha espera o `npm run events:replay`.
   */
  retry?: boolean;
}

/**
 * Ouvinte de um evento do catálogo. Além do `@OnEvent`, protege o método: um erro nunca chega a quem publicou e
 * fica guardado em `event_failures` para reprocessar (Fase 7, item 1). O ouvinte não precisa de `try/catch` próprio.
 */
export function OnDomainEvent<K extends DomainEventName>(
  eventName: K,
  options: OnDomainEventOptions = {},
) {
  // Sem retorno: troca `descriptor.value` no próprio descritor, que o TypeScript aplica depois.
  return (
    target: object,
    key: string | symbol,
    descriptor: TypedPropertyDescriptor<(event: DomainEventMap[K]) => Promise<void>>,
  ): void => {
    const original = descriptor.value;
    if (typeof original !== 'function') {
      throw new Error(`@OnDomainEvent só vale em método (${String(key)})`);
    }
    const listenerClass = target.constructor as DomainListenerEntry['listenerClass'];
    const listenerId = `${listenerClass.name}.${String(key)}`;

    const guarded = async function (this: unknown, event: DomainEventMap[K]): Promise<void> {
      try {
        await original.call(this, event);
      } catch (error) {
        await reportFailure({ eventName, listenerId, event, error, retry: options.retry === true });
      }
    };
    Object.defineProperty(guarded, 'name', { value: String(key) });
    descriptor.value = guarded;

    registry.push({
      eventName,
      listenerId,
      listenerClass,
      handler: original,
    });
    OnEvent(eventName, { async: options.async ?? true })(target, key, descriptor);
  };
}
