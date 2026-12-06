# ADR-011: Eventos de domínio tipados e barramento interno

## Contexto

Até a Fase 6, os módulos conversavam por `EventEmitter2` direto, e o levantamento da Fase 7 (Onda 0) mostrou estes problemas:

- Havia dois nomes para o mesmo evento (`task.statusMoved` e `task.status_moved`, `task.progressUpdated` e
  `task.progress_updated`), e mover uma tarefa no mural não emitia evento nenhum.
- Os eventos levavam o documento Mongoose inteiro, o que prendia os ouvintes ao formato do banco.
- Não havia `userId` nos eventos de tarefa.
- O alerta de desvio e a próxima ocorrência do hábito rodavam dentro de `markAsConcluded`, então uma falha neles
  derrubava a conclusão.
- A falha de um ouvinte ia só para o log, sem registro e sem como reprocessar.

## Decisão

1. **Catálogo tipado** em `Backend/src/shared/events/`. `DomainEvents` dá um nome só por evento
   (`contexto.fato_no_passado`), e `DomainEventMap` liga cada nome à sua classe.
2. **Envelope comum** (`DomainEvent`), com `eventId`, `occurredAt`, `userId` e `version`. Enquanto não houver login,
   o `userId` é `default-user`. Nos eventos de tarefa ele vem do `userId` da tarefa (P-03).
3. **Retrato puro**: o construtor aceita o documento, mas guarda o resultado de `toObject()`. A criação em lote leva só
   os ids.
4. **`DomainEventBus`** com dois métodos:
   - `publish`: avisa e segue.
   - `publishAndWait`: espera os ouvintes declarados com `async: false`.

   A implementação usa o `EventEmitter2`. Há um repasse opcional ao Redis PubSub (`EVENTS_REDIS_PUBSUB`, desligado
   por padrão) que só publica: nada volta do Redis para o processo.

5. **`@OnDomainEvent(nome, { async })`** no lugar de `@OnEvent`. O decorador protege o método: um erro não chega a
   quem publicou e fica guardado em `event_failures`. Para reprocessar, `npm run events:replay` chama de novo só o
   ouvinte que falhou e desiste na 5ª tentativa.
6. **Só dois ouvintes são síncronos (`async: false`)**: o do hábito (`RecurringHabitListener`), porque o Frontend
   espera a próxima ocorrência na resposta, e o do ciclo (`CycleEventsListener`), porque o projeto já volta
   arquivado. Os demais rodam depois da resposta.

## Drivers

- Desacoplar tarefas, jogo e projetos: tarefas e pomodoro não importam nada da gamificação (item 2 da Fase 7).
- Preparar as projeções da Onda D e o SSE da Onda E, que vão consumir os mesmos eventos.
- Uma falha num efeito colateral não pode desfazer o que o usuário fez.

## Onde no código

- `Backend/src/shared/events/`: catálogo, envelope, retrato, barramento, decorador, registro de falhas e relay Redis.
- `Backend/src/tasks/listeners/`: `DeviationAlertListener` e `RecurringHabitListener`.
- `Backend/src/projects/listeners/` e `Backend/src/gamification/listeners/`: os ouvintes migrados.
- `Backend/scripts/replay-event-failures.ts`: o comando de reprocessamento.

## Consequências

- **Positivas:**
  - Nome e carga útil de cada evento são checados pelo compilador.
  - A falha de um ouvinte não se perde e pode ser reprocessada.
  - Mover no mural agora avisa os ouvintes.
  - O alerta de desvio também aparece a cada pomodoro (o `AlertsService` não repete alerta dentro da janela dele).
- **Trade-offs:**
  - Reprocessar só é seguro em ouvinte idempotente. O jogo tem chave de idempotência; o ciclo confere o estado antes
    de mudar. Já a soma de horas do projeto em `task.completed` e `task.progress_updated` somaria de novo se a falha
    tivesse acontecido depois dela (por isso a soma vem depois do recálculo).
  - `publishAndWait` segura a resposta enquanto os ouvintes síncronos rodam; por isso eles são poucos e curtos.
  - O evento reprocessado volta do Mongo como objeto simples: a classe se perde e as datas podem vir como texto. Os
    ouvintes leem só campos e convertem as datas com `new Date(...)`.

## Validação

- `tests/unit/shared/events/catalog.spec.ts`: todo evento tem ouvinte ou está em `AUDIT_ONLY_EVENTS`; nada fora de
  `shared/events` usa `EventEmitter2`, `@OnEvent` ou `.emit(`; só o hábito e o ciclo são síncronos.
- `tests/unit/shared/events/*.spec.ts`: envelope, retrato, decorador, barramento, falhas e reprocessamento.
- `tests/integration/task-lifecycle.characterization.spec.ts`: o app inteiro, incluindo o caso em que um ouvinte falha,
  a conclusão continua valendo, a falha fica guardada e o reprocessamento resolve.

## ADRs relacionadas

- [ADR-002: Separação de Módulos por Domínio](002-module-separation.md)
- [ADR-008: Guardrails de Qualidade](008-cicd-quality-guardrails.md) (o `lint:deps` acusa ciclos de import)
