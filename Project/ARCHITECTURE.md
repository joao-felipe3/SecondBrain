# Arquitetura do Backend: mapa de contextos

Estado depois da Onda E da Fase 7 (dezembro de 2026). As decisões estão nas [ADR-012](adr/012-repositories-and-context-boundaries.md), [ADR-013](adr/013-view-cache-and-live-updates.md) e [ADR-014](adr/014-prompt-registry-and-ai-guardrails.md).

## Visão C4

Os diagramas seguem o modelo C4 (contexto, contêineres, componentes), em Mermaid para o GitHub desenhar.

### Nível 1: contexto

```mermaid
flowchart LR
  user(["Usuário<br/>uma pessoa só, sem login"])
  sb["SecondBrain<br/>tarefas, projetos, pomodoro<br/>e o jogo do herói"]
  gemini[("Google Gemini<br/>geração de texto e embeddings")]
  user -- "usa pelo navegador" --> sb
  sb -- "prompts com id e versão<br/>(ADR-014)" --> gemini
```

### Nível 2: contêineres

```mermaid
flowchart LR
  user(["Usuário"])
  subgraph sb ["SecondBrain"]
    fe["Frontend<br/>Nuxt 3, Vue 3, Pinia"]
    be["Backend<br/>NestJS 11, API REST + SSE"]
    db[("MongoDB<br/>Atlas; em memória nos testes")]
    redis[("Redis (opcional, P-01)<br/>cache e repasse de eventos")]
  end
  gemini[("Google Gemini")]
  user --> fe
  fe -- "HTTP JSON<br/>tipos gerados do OpenAPI" --> be
  be -- "SSE /events/stream<br/>view.updated" --> fe
  be -- "Mongoose" --> db
  be -. "se REDIS_URL existir" .-> redis
  be -- "@google/generative-ai" --> gemini
```

Sem `REDIS_URL`, o cache fica em memória e o repasse de eventos fica desligado. Nada depende dele para funcionar.

### Nível 3: componentes do Backend

```mermaid
flowchart TB
  subgraph http ["Entrada HTTP"]
    ctrl["Controllers<br/>(sem Model; DomainErrorFilter)"]
    sse["LiveUpdatesController<br/>/events/stream"]
  end
  subgraph domain ["Contextos do domínio"]
    tasks["Tarefas<br/>TasksModule"]
    projects["Projetos e planejamento<br/>ProjectsModule"]
    rtm["Rastreabilidade<br/>TraceabilityModule"]
    pomodoro["Pomodoro<br/>PomodoroModule"]
    game["Jogo<br/>GamificationModule"]
    player["Herói<br/>PlayerModule"]
    settings["Configurações<br/>SettingsModule"]
  end
  subgraph shared ["shared/"]
    bus["DomainEventBus<br/>@OnDomainEvent, event_failures"]
    stores["TaskStoreModule, ProjectStoreModule<br/>repositórios com tipos do domínio"]
    cache["ViewCache<br/>cache por etiqueta"]
    live["LiveUpdatesService<br/>trackChanges, juntar avisos"]
  end
  subgraph ai ["ai/ (infraestrutura, global)"]
    registry["Registro de prompts<br/>e guardrails"]
    executor["GeminiExecutorService"]
  end
  ctrl --> tasks & projects & rtm & pomodoro & game & player & settings
  tasks & projects --> stores
  rtm --> tasks & projects
  projects --> tasks & pomodoro
  player --> game
  game --> pomodoro
  tasks & pomodoro & settings & game -- "publicam" --> bus
  bus -- "entrega" --> projects & game & tasks
  stores -- "gravação" --> live
  live --> cache
  live --> sse
  tasks & projects & rtm --> registry
  registry --> executor
```

As setas de `bus` mostram quem ouve. A camada `ai/` não importa nenhum contexto (`ai-not-to-domain`).

## Contextos e módulos

| Contexto                | Módulo Nest          | Pasta               | Coleções que registra (dono)                                             |
| :---------------------- | :------------------- | :------------------ | :----------------------------------------------------------------------- |
| Tarefas                 | `TasksModule`        | `src/tasks/`        | `TaskDependency`, `ProjectBuffer`, `TaskCompletionFeedback`, `TaskAlert` |
| Projetos e planejamento | `ProjectsModule`     | `src/projects/`     | `ProjectWave`, `ProjectProgress`, `WBSNode`, `Risk`                      |
| Rastreabilidade (RTM)   | `TraceabilityModule` | `src/traceability/` | `Requirement`                                                            |
| Jogo                    | `GamificationModule` | `src/gamification/` | livro-razão, personagem, recompensas, ciclos e saque                     |
| Pomodoro                | `PomodoroModule`     | `src/pomodoro/`     | `PomodoroSession`                                                        |
| Herói                   | `PlayerModule`       | `src/player/`       | `Player`, `XpEntry`, `Checkin`                                           |
| IA (infraestrutura)     | `AIModule` (global)  | `src/ai/`           | nenhuma                                                                  |

`Task` e `Project` ficam com os repositórios (`TaskStoreModule` e `ProjectStoreModule`), importados por quem lê ou
grava. Fora de `repositories/` ninguém injeta o Model deles, e controller nenhum injeta Model: as duas regras estão
no `eslint.config.mjs`.

### Mapa dos contextos

```mermaid
flowchart LR
  tasks["Tarefas"]
  projects["Projetos e<br/>planejamento"]
  rtm["Rastreabilidade"]
  pomodoro["Pomodoro"]
  game["Jogo"]
  player["Herói"]
  settings["Configurações"]
  ai["IA<br/>(infraestrutura)"]
  projects -- "importa (cliente)" --> tasks
  projects -- "lê sessões" --> pomodoro
  rtm -- "importa" --> tasks & projects
  player -- "importa" --> game
  game -- "lê sessões" --> pomodoro
  tasks -. "eventos task.*" .-> projects & game
  pomodoro -. "pomodoro.session_logged" .-> game
  settings -. "settings.updated" .-> game
  game -. "cycle.*" .-> projects
  tasks & projects & rtm --> ai
```

Linha cheia: importação de módulo (o de cima é cliente do de baixo). Pontilhada: evento de domínio, sem importação.

**Quem importa quem** (sem ciclos, conferido pelo `npm run lint:deps`):

- `ProjectsModule` importa `TasksModule` e `PomodoroModule` (a revisão semanal lê as sessões).
- `TraceabilityModule` importa `TasksModule` e `ProjectsModule`; ninguém importa a rastreabilidade.
- `GamificationModule` importa `PomodoroModule` (os ciclos leem as sessões).
- `PlayerModule` importa `GamificationModule`.
- `AIModule` é global: qualquer módulo usa os serviços de IA sem importá-lo. A IA não importa o domínio (regra
  `ai-not-to-domain` do `lint:deps`): os casos de uso de IA com regra de projeto (rascunhos, WBS, ondas) moram em
  `projects/`.

Os módulos não chamam o jogo: tarefas, projetos e pomodoro publicam eventos de domínio (ADR-011) e o jogo ouve.

**Exceção registrada:** `GamificationModule` também registra `XpEntry` e `Checkin`, do herói. Só a importação única
do XP antigo (`player-xp-import.service.ts`) os lê, e importar o `PlayerModule` ali fecharia um ciclo. A exceção sai
quando a importação for removida.

## Catálogo de eventos

Nomes em `src/shared/events/catalog.ts` (`contexto.fato_no_passado`); as classes ficam ao lado
(`task.events.ts`, `game.events.ts`…). Os ouvintes rodam depois da resposta (assíncronos), a não ser os marcados
"síncrono". Falha de ouvinte vai para `event_failures` e pode ser reprocessada (P-04). Com `REDIS_URL`, todo evento
também sai no canal do Redis para consumidores de fora.

| Evento                    | Quem publica                                  | Quem ouve                                                                                                     |
| :------------------------ | :-------------------------------------------- | :------------------------------------------------------------------------------------------------------------ |
| `task.created`            | `TasksWriteService`                           | projetos (`TaskEventsListener`: estatísticas)                                                                 |
| `task.bulk_created`       | `TasksWriteService`                           | projetos (estatísticas)                                                                                       |
| `task.updated`            | `TasksWriteService`                           | projetos (estatísticas)                                                                                       |
| `task.status_moved`       | `TasksCompletionService`                      | projetos (estatísticas)                                                                                       |
| `task.progress_updated`   | `TasksCompletionService`, `TasksService`      | projetos (horas trabalhadas); tarefas (`DeviationAlertListener`)                                              |
| `task.completed`          | `TasksCompletionService`                      | jogo (XP e moedas no livro-razão); projetos (horas e progresso); tarefas (alerta de desvio; hábito, síncrono) |
| `task.recurring_skipped`  | `TasksCompletionService`                      | jogo (registro; a sequência continua); tarefas (hábito, síncrono)                                             |
| `task.postponed`          | `TasksWriteService`, `TasksCompletionService` | monitoramento (regras se-então); tarefas (hábito, síncrono)                                                   |
| `task.deleted`            | `TasksWriteService`, `TasksRecurringService`  | projetos (estatísticas)                                                                                       |
| `pomodoro.session_logged` | `PomodoroService`                             | jogo                                                                                                          |
| `settings.updated`        | `SettingsService`                             | jogo                                                                                                          |
| `cycle.closed`            | `CyclesService` (jogo)                        | projetos (`CycleEventsListener`, síncrono: arquiva)                                                           |
| `cycle.reopened`          | `CyclesService` (jogo)                        | projetos (síncrono: desarquiva)                                                                               |
| `game.reward_granted`     | `GameLedgerService`                           | ninguém: auditoria e o WebSocket da Fase 10                                                                   |
| `game.level_up`           | `GameLedgerService`                           | ninguém: auditoria                                                                                            |
| `character.checked_in`    | `CharacterService`                            | ninguém: auditoria                                                                                            |

Um teste falha se um evento fora da lista de auditoria (`AUDIT_ONLY_EVENTS`) ficar sem ouvinte. O teste de carga
(`npm run test:load`) confere que 500 `task.completed` seguidos chegam todos ao livro-razão, sem falha de ouvinte.

## Tarefa: campos por contexto

A coleção `tasks` é uma só (P-02). A separação está nos tipos (`src/tasks/domain/task.types.ts`), e o
`TaskRecord` que os repositórios devolvem junta os três contextos num objeto puro.

| Contexto                                        | Campos                                                                                                                                                                                                                                                                                                                         | Quem grava                                                                                                                                                                           |
| :---------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Núcleo** (`TaskCoreContext`)                  | `userId`, `name`, `description`, `definitionOfDone`, `checklist`, `deadline`, `notification`, `priority`, `difficult`, `status`, `statusUpdatedAt`, `kanbanOrder`, `isConcluded`, `late`, `project`, `parentTaskId`, recorrência (`recurrency`, `recurringRule`, `parentRecurringId`, `isRecurringInstance`, `recurringState`) | `TasksWriteService`, `TasksCompletionService` (estado, conclusão, mural), `TasksRecurringService`, `ChecklistOperationsService`. O replanejamento das ondas também move o `deadline` |
| **Planejamento** (`TaskPlanningContext`)        | pomodoros (`pomodorosPlanned`, `pomodorosDid`), PERT (`pert*`), WBS e ondas (`parentWbsNodeId`, `wbsPath`, `waveId`, `waveSliceId`, `generationBatchId`, `milestoneId`), EVM (`evm*`), tipo e modo (`microTaskType`, `cognitiveMode`, `contextTag`, `themeTag`)                                                                | `TasksPertService`, a conversão da WBS e o detalhamento das ondas (projetos), `TasksCompletionService` (pomodoro feito). Os campos `evm*` hoje só são lidos                          |
| **Rastreabilidade** (`TaskTraceabilityContext`) | `requirementIds`, `journeyItemIds`, `rtmRisk`, `rtmRiskReason`                                                                                                                                                                                                                                                                 | a RTM. Hoje só são lidos: o vínculo vive no `Requirement`                                                                                                                            |
| **Jogo**                                        | nenhum                                                                                                                                                                                                                                                                                                                         | `experience` e `prize` são legado (P-06): ficam no banco, e os mapeadores não os leem nem gravam. A recompensa sai só do livro-razão do jogo                                         |

## Projeto: campos por contexto

Tipos em `src/projects/domain/project.types.ts`.

| Contexto                                    | Campos                                                                                                                          | Quem grava                                                                                  |
| :------------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------ | :------------------------------------------------------------------------------------------ |
| **Núcleo** (`ProjectCoreContext`)           | `userId`, `name`, `description`, `color`, `kind`, `status`, `startDate`, `deadline`, `tasks`, `backlogIdeas`, `archivedByCycle` | `ProjectsService`; o ouvinte do ciclo arquiva e desarquiva                                  |
| **Planejamento** (`ProjectPlanningContext`) | `smartObjective`, `shortTermGoal`, `midTermGoal`, `longTermGoal`, `yearlyGoals`                                                 | criação do projeto, `PaceService` (metas por ano)                                           |
| **Análise** (`ProjectAnalyticsContext`)     | `plannedHours`, `totalHoursWorked`, `progressPercentage`                                                                        | `ProjectStatsService`. O `plannedHours` entra na criação e é recalculado pelas estatísticas |
| **Jogo**                                    | nenhum                                                                                                                          | `experience` e `reward` são legado (P-06), como na tarefa                                   |

## Frontend: o herói como ator

Estado da Fase 6/10 no Frontend ([ADR-015](adr/015-hero-actor-and-stage.md)). O app diz o que aconteceu; o ator decide
a reação; o desenho só executa. A Fase 10 liga a FSM de combate do servidor no mesmo lugar.

```mermaid
flowchart LR
  subgraph app["O que o app já sabe"]
    L["Nível novo<br/>(player.leveledUpTo)"]
    G["Ganhos do razão<br/>(player.recent)"]
    P["Foco em andamento<br/>(usePomodoro)"]
    E["Energia e peso<br/>(wellbeing)"]
  end
  subgraph fase10["Fase 10 (a trazer)"]
    WS["WebSocket: FSM de combate<br/>IDLE, CHARGING, FLOW, INTERRUPTED"]
  end
  R["useHeroReactions"]
  S["stores/heroActor<br/>react() · setFocusing()"]
  A["heroActor.ts<br/>REACTIONS · COMBAT_STATE_MAP"]
  H["HeroAvatar<br/>gesto + parâmetros"]
  PP["prepareHeroPuppet<br/>itens presos aos ossos + foco"]
  C["GuildPuppetCanvas<br/>(boneco 2D, WebGL)"]
  L --> R
  G --> R
  P --> R
  R --> S
  WS -.-> S
  S --> A
  E --> H
  S --> H
  A --> H
  H --> C
  PP --> C
```

- **Ator** = rig (`puppet.json`) + tabela estado → parâmetros e gesto. Inimigos usam o mesmo `GuildPuppetCanvas` e a
  mesma ideia de store, cada um com o seu rig.
- **Palco** = layout: canvases lado a lado e CSS, sem motor de cena.
- Estados de combate sem arte (dano, ataque, vitória) estão como `pendingArt` na `COMBAT_STATE_MAP`.

## Regras da camada

- **Tipos do domínio, não documentos.** Repositórios devolvem objetos puros: `id` e `_id` em texto, datas como `Date`,
  sem `save()` nem getters. Na mudança parcial (`TaskPatch`, `ProjectPatch`), `null` apaga o campo (`$unset`).
- **Casos de uso direto.** Os controllers chamam o serviço que faz o trabalho (`TasksWriteService`,
  `TasksCompletionService`, `TaskQueryService`…). A fachada `TasksService` guarda só o que tem regra própria.
- **Erros do domínio.** Os serviços lançam `NotFoundError`, `InvalidInputError`, `ConflictError` e `AiRateLimitError`
  (`src/shared/errors/`); o `DomainErrorFilter` global responde 404, 400, 409 e 429. Controller não lê o texto da
  mensagem para escolher o status.
- **Cache e avisos ao vivo** ([ADR-013](adr/013-view-cache-and-live-updates.md)). Toda gravação pelo Mongoose nas
  coleções das visões avisa (`trackChanges`); o aviso derruba o cache por etiqueta (`ViewCache`) e vira um
  `view.updated` no fluxo SSE (`/events/stream`). Os eventos de domínio seguem sendo como um módulo reage ao outro.
- **IA com registro e guardrails** ([ADR-014](adr/014-prompt-registry-and-ai-guardrails.md)). Toda chamada leva o
  `promptId` do registro (`src/ai/registry/`) e o log grava `id@versão`. Os fluxos de resposta curta usam
  `generateValidated`: saneia, valida com o esquema do prompt, tenta mais uma vez com o erro anexado e, se falhar,
  deixa a regra local da funcionalidade responder. Histórico longo passa pelo `ContextWindowManager`.
- **Configuração por módulo.** `registerAs` agrupa as variáveis de um módulo com padrão e limites
  (`src/tasks/config/tasks.config.ts`), sobre a leitura validada de `src/config/env.ts`. Só o módulo de tarefas
  migrou até agora; os outros estão nas pendências do plano.
