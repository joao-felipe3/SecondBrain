# Arquitetura do SecondBrain

Como o sistema está montado em 25/12/2026, perto do release. O porquê de cada escolha está nas [ADRs](adr/README.md); aqui
fica o mapa: as partes, quem depende de quem e as regras que valem para código novo.

- [Visão C4](#visão-c4): as partes do sistema
- [Contextos e módulos](#contextos-e-módulos) e [catálogo de eventos](#catálogo-de-eventos) do Backend
- [Trabalho em segundo plano](#trabalho-em-segundo-plano)
- [Tarefa](#tarefa-campos-por-contexto) e [projeto](#projeto-campos-por-contexto): campos por contexto
- [Frontend](#frontend) e [Guardião e extensão](#guardião-e-extensão)
- [Acesso](#acesso), [publicação](#publicação) e [testes](#testes-e-conferências)
- [Regras do código](#regras-do-código)

## Visão C4

### Nível 1: contexto

```mermaid
flowchart LR
  user(["Usuário<br/>um dono só"])
  sb["SecondBrain<br/>tarefas, projetos, foco, rotina<br/>e o jogo do herói"]
  gemini[("Google Gemini<br/>texto, embeddings, pesquisa e música")]
  github[("GitHub<br/>avisos de push e pull request")]
  push[("Serviço de push<br/>do navegador")]
  user -- "usa no computador<br/>e no celular" --> sb
  sb -- "prompts com id e versão" --> gemini
  github -- "webhook assinado" --> sb
  sb -- "avisos com o app fechado" --> push
  push --> user
```

Gemini, GitHub e push são opcionais no uso: sem eles, as funções que dependem deles ficam de fora e o resto continua.

### Nível 2: contêineres

```mermaid
flowchart LR
  user(["Usuário"])
  subgraph pc ["Computador (opcional)"]
    ext["Extensão<br/>Chrome e Edge"]
    guard["Guardião<br/>Tauri 2, Rust"]
  end
  subgraph sb ["SecondBrain"]
    fe["Frontend<br/>Nuxt 4, Vue 3, Pinia<br/>instalável, abre sem internet"]
    be["Backend<br/>NestJS 11"]
    db[("MongoDB<br/>Atlas; em memória nos testes")]
    redis[("Redis (opcional)<br/>cache e repasse de eventos")]
  end
  gemini[("Google Gemini")]
  user --> fe
  fe -- "HTTP JSON" --> be
  be -- "SSE /events/stream" --> fe
  fe <-- "WebSocket /combat" --> be
  ext -- "domínio da aba<br/>só em 127.0.0.1" --> guard
  guard -- "HTTP com a credencial<br/>do aparelho" --> be
  be -- "Mongoose" --> db
  be -. "se REDIS_URL existir" .-> redis
  be --> gemini
```

Nada depende do Redis: sem `REDIS_URL`, o cache fica em memória. O repasse de eventos pede também `EVENTS_REDIS_PUBSUB=1`.

### Nível 3: camadas do Backend

```mermaid
flowchart TB
  subgraph entrada ["Entrada"]
    ctrl["Controllers<br/>HTTP"]
    ws["CombatGateway<br/>WebSocket"]
    sse["LiveUpdatesController<br/>SSE"]
  end
  subgraph dominio ["Domínio"]
    core["Núcleo<br/>tarefas, projetos, foco, rotina"]
    life["Organização pessoal<br/>lembretes, ausências, áreas, vencimentos"]
    game["Jogo<br/>herói, combate, crônicas, aventura"]
    watch["Percepção<br/>vigília, progresso, avisos"]
    reflect["Reflexão<br/>diário, espelho, evolução, memória"]
  end
  subgraph base ["shared/"]
    auth["Sessão e guard"]
    bus["DomainEventBus"]
    jobs["JobQueue"]
    live["LiveUpdatesService<br/>e ViewCache"]
  end
  repos["Repositórios de tarefa e projeto"]
  ai["ai/<br/>prompts, conferência e orçamento"]
  auth --> entrada
  entrada --> dominio
  dominio --> repos
  dominio -- "publica e ouve" --> bus
  bus -- "falha que pode repetir" --> jobs
  dominio --> ai
  repos -- "toda gravação avisa" --> live
  live --> sse
```

## Contextos e módulos

Os módulos ficam em `Backend/src/`. Na coluna "Importa", o sufixo `Module` foi omitido. Tudo o que está em
[Base comum](#base-comum) como global não precisa ser importado.

### Núcleo

| Módulo               | Pasta           | Coleções de que é dono                                                                                                                                                                                | Importa                                                                                                                   |
| :------------------- | :-------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------ |
| `TasksModule`        | `tasks/`        | `TaskDependency`, `ProjectBuffer`, `TaskCompletionFeedback`, `TaskAlert`                                                                                                                              | TaskStore, ProjectStore, Settings, Pomodoro                                                                               |
| `ProjectsModule`     | `projects/`     | `ProjectWave`, `Risk`, `ProjectProgress`, `WBSNode`, `ProjectMaterial`, `ProjectMaterialChunk`, `ProjectChatMessage`, `ProjectResult`, `ProjectPlanReview`, `AgentRun`, `WeekAdjustment`, `NightPlan` | AppChanges, Jobs, Memory, Tasks, TaskStore, ProjectStore, Settings, Pomodoro, Routine, Gamification, LightWeek, CyclePlan |
| `TraceabilityModule` | `traceability/` | `Requirement`                                                                                                                                                                                         | Tasks, TaskStore, Projects                                                                                                |
| `PomodoroModule`     | `pomodoro/`     | `PomodoroSession`                                                                                                                                                                                     | TaskStore, Settings                                                                                                       |
| `RoutineModule`      | `routine/`      | `RoutineBlock`, `AnchorCompletion`, `DayClosing`, `DayLayout`, `Commitment`                                                                                                                           | TaskStore, AiTasks                                                                                                        |
| `TemplatesModule`    | `templates/`    | `TaskTemplate`                                                                                                                                                                                        | nenhum                                                                                                                    |
| `SettingsModule`     | `settings/`     | `Settings`                                                                                                                                                                                            | nenhum                                                                                                                    |

`Task`, `TaskTrash` e `Project` são dos repositórios (`TaskStoreModule` e `ProjectStoreModule`), que qualquer módulo pode importar
para ler ou gravar.

### Organização pessoal

| Módulo                 | Pasta              | Coleções de que é dono                       | Importa                                                                        |
| :--------------------- | :----------------- | :------------------------------------------- | :----------------------------------------------------------------------------- |
| `CognitiveModule`      | `cognitive/`       | `BrainDumpItem`, `WoopPlan`, `FreshStartLog` | AI, Chronicles, Gamification, Monitoring, ProjectStore, Settings, TaskStore    |
| `RemindersModule`      | `reminders/`       | `ReminderKey`                                | Gamification, NotificationsPush, Tasks                                         |
| `AbsenceModule`        | `absence/`         | nenhuma (`Absence` é da base comum)          | Cognitive, Gamification, Tasks                                                 |
| `WeekPrioritiesModule` | `week-priorities/` | `WeekPriorities`                             | TaskStore                                                                      |
| `LifeAreasModule`      | `life-areas/`      | `LifeAreas`                                  | ProjectStore, TaskStore                                                        |
| `DueItemsModule`       | `due-items/`       | `DueItem`                                    | Gamification, NotificationsPush                                                |
| `WellbeingModule`      | `wellbeing/`       | `WellbeingEntry`, `WellbeingSettings`        | nenhum: é dado de saúde, só a rota dele lê, e não vai para a IA nem para o log |

### Jogo

| Módulo               | Pasta           | Coleções de que é dono                                                                                                                                | Importa                                                                       |
| :------------------- | :-------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------- |
| `GamificationModule` | `gamification/` | `GameLedgerEntry`, `CharacterState`, `GameReward`, `GameCycle`, `GameLoot`, `DurabilitySignal`, `VitalEvent`, `EffortLog`, `SourceLock`, `RewardPass` | Settings, Templates, TaskStore, Routine, ProjectStore, Pomodoro               |
| `PlayerModule`       | `player/`       | `Player`, `XpEntry`, `Checkin`                                                                                                                        | Gamification                                                                  |
| `RpgModule`          | `rpg/`          | `RpgEntity`, `RealmLore`, `RpgGenerationJob`                                                                                                          | AI, Settings, TaskStore, Pomodoro, Gamification                               |
| `CombatModule`       | `combat/`       | `CombatSession`, `CriticalStrikeLog`                                                                                                                  | Auth, Gamification, NotificationsPush, ProjectStore, Rpg, Settings, TaskStore |
| `ChroniclesModule`   | `chronicles/`   | `ChronicleEntry`, `BardSong`                                                                                                                          | AI, Gamification, Rpg, Settings, Pomodoro, TaskStore, ProjectStore            |
| `AdventureModule`    | `adventure/`    | `AdventureState`                                                                                                                                      | Gamification, Settings                                                        |
| `RecoveryModule`     | `recovery/`     | nenhuma                                                                                                                                               | Gamification, Monitoring, Adventure, Pomodoro                                 |
| `VitalAlertsModule`  | `vital-alerts/` | nenhuma                                                                                                                                               | Gamification, Monitoring                                                      |

### Percepção

| Módulo                    | Pasta                 | Coleções de que é dono                                                                                                                      | Importa                                                                                  |
| :------------------------ | :-------------------- | :------------------------------------------------------------------------------------------------------------------------------------------ | :--------------------------------------------------------------------------------------- |
| `MonitoringModule`        | `monitoring/`         | `MonitoringPrivacyRule`, `ContextSignal`, `IfThenRule`, `InterventionLog`, `GuardianConfig`, `GuardianFocus`, `FocusContract`, `EmaCheckin` | AI, Combat, Settings, Gamification, Pomodoro, Progress, Routine, TaskStore, ProjectStore |
| `ProgressModule`          | `progress/`           | `AutoRule`, `ProgressSuggestion`, `TaskLink`                                                                                                | AiTasks, AppChanges, Gamification, Pomodoro, Routine, Settings, Tasks                    |
| `NotificationsPushModule` | `notifications-push/` | `PushSubscription`                                                                                                                          | Settings, Routine, Gamification                                                          |
| `ClosedAppNoticesModule`  | `closed-app-notices/` | `RunningSession`, `NoticeKey`                                                                                                               | Gamification, Monitoring, NotificationsPush, Recovery, Routine, Settings, Tasks          |

### Reflexão

| Módulo            | Pasta        | Coleções de que é dono                                              | Importa                                                                                                       |
| :---------------- | :----------- | :------------------------------------------------------------------ | :------------------------------------------------------------------------------------------------------------ |
| `JournalModule`   | `journal/`   | `TaskHistory`                                                       | Gamification, Pomodoro, Settings, TaskStore                                                                   |
| `MirrorModule`    | `mirror/`    | `Debrief`, `PatternChoice`, `SelfProfile`, `StartHelp`, `Technique` | CyclePlan, Gamification, Journal, LightWeek, Monitoring, Pomodoro, ProjectStore, Routine, Settings, TaskStore |
| `CyclePlanModule` | `mirror/`    | `CyclePlan`                                                         | Gamification, LightWeek, Pomodoro, ProjectStore, TaskStore                                                    |
| `LightWeekModule` | `mirror/`    | `LightWeek`                                                         | nenhum                                                                                                        |
| `EvolutionModule` | `evolution/` | nenhuma: só lê e calcula                                            | Gamification, LifeAreas, Pomodoro, Projects, Settings, TaskStore, Monitoring, Mirror                          |
| `MemoryModule`    | `memory/`    | `MemoryItem`, `MemoryState`                                         | AI, Jobs, ProjectStore, TaskStore                                                                             |

### Base comum

| Módulo                  | Pasta                 | O que dá aos outros                                                                            | Coleções                                             | Global |
| :---------------------- | :-------------------- | :--------------------------------------------------------------------------------------------- | :--------------------------------------------------- | :----: |
| `AuthModule`            | `shared/auth/`        | a sessão do dono, o guard e a credencial do Guardião                                           | `OwnerCredential`, `AuthSession`, `DeviceCredential` |  não   |
| `DomainEventsModule`    | `shared/events/`      | o barramento e o registro de falhas dos ouvintes                                               | `EventFailure`                                       |  sim   |
| `JobsModule`            | `shared/jobs/`        | a fila de trabalhos no MongoDB                                                                 | `BackgroundJob`                                      |  sim   |
| `AppChangesModule`      | `shared/app-changes/` | o registro do que o app mudou sozinho, com desfazer                                            | `AppChange`                                          |  sim   |
| `AbsenceCalendarModule` | `shared/absence/`     | os dias em que a pessoa está fora, para ninguém cobrar                                         | `Absence`                                            |  sim   |
| `CacheModule`           | `shared/cache/`       | cache geral e cache das visões, por etiqueta                                                   | nenhuma                                              |  sim   |
| `LiveUpdatesModule`     | `shared/live/`        | os avisos ao vivo (SSE)                                                                        | nenhuma                                              |  não   |
| `AIModule`              | `ai/`                 | todas as chamadas à IA. `AiTasksModule`, `AiProjectsModule` e `AiBudgetModule` são partes dele | `AiSpendDay`                                         |  sim   |
| `BackupModule`          | `backup/`             | a cópia criptografada do banco, uma por dia e a pedido (`BACKUP.md`)                           | nenhuma                                              |  não   |
| `HeartbeatModule`       | `heartbeat/`          | o sinal de vida do app, para o aviso de queda (`DEPLOY.md`)                                    | nenhuma                                              |  não   |
| `DataExportModule`      | `data-export/`        | o "Exportar tudo". Coleção nova precisa entrar no catálogo dele, ou um teste falha             | nenhuma                                              |  não   |
| `DataResetModule`       | `data-reset/`         | o "Recomeçar do zero". Coleção nova precisa entrar num grupo ou em `KEPT`, ou um teste falha   | nenhuma                                              |  não   |

### Como os contextos se ligam

```mermaid
flowchart TB
  reflect["Reflexão"]
  watch["Percepção"]
  life["Organização pessoal"]
  game["Jogo"]
  projects["Projetos"]
  tasks["Tarefas, pomodoro,<br/>rotina e configurações"]
  repos[("Repositórios de<br/>tarefa e projeto")]
  reflect --> watch & game & projects & tasks
  life --> watch & game & tasks
  watch --> game & tasks
  projects --> game & tasks
  projects -- "memória, semana leve<br/>e plano do ciclo" --> reflect
  game --> tasks
  game -- "combate, recuperação<br/>e alertas dos vitais" --> watch
  tasks --> repos
  tasks -. "task.*, pomodoro.*,<br/>settings.*, anchor.*" .-> game & projects & watch & reflect
  game -. "cycle.*" .-> projects
```

Linha cheia: importação de módulo. Pontilhada: evento de domínio, sem importação. O desenho junta módulos em grupos e mostra só as
ligações principais; a lista exata é a das tabelas.

- **Tarefas e pomodoro não importam o módulo do jogo.** Eles publicam o que aconteceu, e o jogo ouve
  ([ADR-011](adr/011-domain-events-bus.md)). Tarefas usa apenas funções puras de data que moram em `gamification/`.
- **Projetos lê o jogo** para o plano da noite, a semana leve e o ajuste da semana: a Energia, o esforço e o fuso da pessoa.
- **Setas nos dois sentidos entre grupos não são ciclo de módulos.** Projetos usa três módulos pequenos da reflexão, e quem importa
  projetos é a evolução. Do mesmo jeito, combate, recuperação e alertas dos vitais usam a percepção, que lê o jogo. O
  `npm run lint:deps` avisa sobre importação circular entre arquivos.
- **A IA não conhece o domínio.** `ai/` não importa nenhum contexto (regra `ai-not-to-domain`, que barra). Caso de uso com regra de
  projeto mora em `projects/`.

**Coleções emprestadas.** Alguns módulos leem, ou completam, a coleção de outro registrando o schema dele, para não fechar um ciclo
de módulos:

| Coleção                       | Dono           | Também registram                         |
| :---------------------------- | :------------- | :--------------------------------------- |
| `XpEntry`, `Checkin`          | `player`       | `gamification` (importação do XP antigo) |
| `Debrief`                     | `mirror`       | `tasks`, `evolution`                     |
| `StartHelp`                   | `mirror`       | `evolution`                              |
| `ContextSignal`, `EmaCheckin` | `monitoring`   | `evolution`                              |
| `InterventionLog`             | `monitoring`   | `recovery`                               |
| `VitalEvent`                  | `gamification` | `recovery`                               |
| `DayClosing`                  | `routine`      | `notifications-push`                     |
| `TaskLink`                    | `progress`     | `projects`                               |
| `BrainDumpItem`               | `cognitive`    | `memory`                                 |

## Catálogo de eventos

Nomes em `src/shared/events/catalog.ts` (`contexto.fato_no_passado`); as classes ficam ao lado. Os ouvintes rodam depois da
resposta, a não ser os marcados "síncrono".

| Evento                       | Quem publica                                  | Quem ouve                                                                                                                                                         |
| :--------------------------- | :-------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `task.created`               | `TasksWriteService`                           | projetos (estatísticas); rpg (monstro da tarefa)                                                                                                                  |
| `task.bulk_created`          | `TasksWriteService`                           | projetos; rpg                                                                                                                                                     |
| `task.updated`               | `TasksWriteService`, `TaskArchiveService`     | projetos; memória ↻                                                                                                                                               |
| `task.status_moved`          | `TasksCompletionService`                      | projetos; monitoramento; diário; memória ↻                                                                                                                        |
| `task.progress_updated`      | `TasksCompletionService`, `TasksService`      | projetos (horas); tarefas (alerta de desvio)                                                                                                                      |
| `task.completed`             | `TasksCompletionService`                      | tarefas (próxima do hábito e próxima da repetição, síncronos; alerta de desvio); jogo (XP e moedas) ↻; projetos; combate; crônicas; diário; memória ↻; Academia ↻ |
| `task.reopened`              | `TasksCompletionService`                      | projetos (estatísticas); Academia (módulo ligado) ↻                                                                                                               |
| `task.recurring_skipped`     | `TasksCompletionService`                      | tarefas (hábito, síncrono); jogo ↻                                                                                                                                |
| `task.postponed`             | `TasksWriteService`, `TasksCompletionService` | tarefas (hábito, síncrono); monitoramento (regras se-então); diário                                                                                               |
| `task.deleted`               | `TasksWriteService`, `TasksRecurringService`  | projetos; tarefas (dependências); memória ↻                                                                                                                       |
| `project.deleted`            | `ProjectsService`                             | Academia (solta a trilha) ↻                                                                                                                                       |
| `pomodoro.session_logged`    | `PomodoroService`                             | jogo ↻; combate; aventura; monitoramento (sinais e regras se-então)                                                                                               |
| `pomodoro.session_tracked`   | `PomodoroService`                             | jogo                                                                                                                                                              |
| `pomodoro.session_untracked` | `PomodoroService`                             | jogo (estorno) ↻                                                                                                                                                  |
| `study.session_logged`       | `AcademyFocusService`                         | jogo ↻; progresso (sugestões); Academia (horas do projeto de estudo) ↻                                                                                            |
| `settings.updated`           | `SettingsService`                             | jogo                                                                                                                                                              |
| `anchor.completed`           | `AnchorService` (rotina)                      | jogo (Durabilidade) ↻                                                                                                                                             |
| `anchor.skipped`             | `AnchorService` (rotina)                      | jogo (Durabilidade) ↻                                                                                                                                             |
| `anchor.undone`              | `AnchorService` (rotina)                      | jogo (Durabilidade) ↻                                                                                                                                             |
| `cycle.closed`               | `CyclesService` (jogo)                        | projetos (arquiva, síncrono)                                                                                                                                      |
| `cycle.reopened`             | `CyclesService` (jogo)                        | projetos (desarquiva, síncrono)                                                                                                                                   |
| `game.reward_granted`        | `GameLedgerService`                           | combate (recuo quando a vida cai); alertas dos vitais                                                                                                             |
| `game.level_up`              | `GameLedgerService`                           | crônicas (marco)                                                                                                                                                  |
| `vital.changed`              | `VitalLogService` (jogo)                      | combate; alertas dos vitais                                                                                                                                       |
| `character.energy_reported`  | `CharacterService` (jogo)                     | monitoramento (regras se-então)                                                                                                                                   |
| `adventure.region_finished`  | `AdventureService`                            | crônicas                                                                                                                                                          |
| `intervention.opened`        | `InterventionEngineService` (monitoramento)   | avisos com o app fechado                                                                                                                                          |
| `github.activity`            | `GithubWebhookController` (combate)           | progresso (sugestões)                                                                                                                                             |
| `braindump.changed`          | `BrainDumpService`, `SomedayService`          | memória ↻                                                                                                                                                         |
| `ai.budget_reached`          | `AiBudgetService`                             | tarefas (cria o alerta)                                                                                                                                           |
| `backup.failed`              | `DailyBackupService`                          | tarefas (cria o alerta)                                                                                                                                           |
| `character.checked_in`       | `CharacterService` (jogo)                     | ninguém: auditoria                                                                                                                                                |
| `day.closed`                 | `ClosingService` (rotina)                     | ninguém: auditoria                                                                                                                                                |

**↻** marca o ouvinte com `retry: true`: a falha é tentada de novo sozinha, pela fila. Só entra quem pode repetir sem somar duas vezes.
A falha dos outros fica em `event_failures` até alguém rodar `npm run events:replay`.

Evento sem ouvinte precisa estar em `AUDIT_ONLY_EVENTS`; fora dela, um teste falha.

## Trabalho em segundo plano

Tudo roda no processo do Backend, e **só o servidor de uso cuida disso** (`NODE_ENV=production`; quem decide é `runsBackgroundWork`, em
`config/env.ts`). O de desenvolvimento abre um banco de teste, ao lado do de uso (`config/database.ts`), e fica parado para não gastar IA à
toa. Para testar, `BACKGROUND_WORK=true`. No banco de uso (`REAL_DATABASE=true`), com o outro servidor no ar, isso não pode: sem as chaves
do push, ele daria por avisado um lembrete que nunca chegou, e a cada reinício interromperia o que o outro está fazendo. Serviço novo que
rode sozinho começa por essa pergunta.

- **Fila** (`JobQueue`, [ADR-033](adr/033-background-jobs-and-app-changes.md)): conferida a cada 30 segundos, um trabalho por vez, até 4
  tentativas. Um trabalho pode rodar mais de uma vez, e o resultado precisa ser o mesmo. Usam: plano da noite, memória, entrega de
  lembretes, das âncoras e dos avisos da Vigília, e ouvintes com `retry`.
- **Verificações por tempo**, cada uma no serviço dono:

| O que confere                                                                                         | De quanto em quanto | Serviço                                                                                      |
| :---------------------------------------------------------------------------------------------------- | :------------------ | :------------------------------------------------------------------------------------------- |
| Lembretes cuja hora chegou                                                                            | 15 s                | `RemindersService`                                                                           |
| Fim do foco e da pausa ([ADR-041](adr/041-notices-with-the-app-closed.md))                            | na hora             | `RunningSessionsService`                                                                     |
| Âncoras que começaram                                                                                 | 30 s                | `AnchorNoticesService`                                                                       |
| Regras se-então com hora marcada e adiamentos que venceram                                            | 1 min               | `InterventionEngineService`                                                                  |
| Sessões encerradas ainda ligadas ao combate                                                           | 1 min               | `CombatGateway`                                                                              |
| Vencimentos, regras automáticas de progresso, metas semanais de hábito e o lembrete de encerrar o dia | 10 min              | `DueNoticesService`, `AutoRulesService`, `WeeklyGoalCarryService`, `ShutdownReminderService` |
| Tarefas atrasadas que viram ameaça                                                                    | 1 h                 | `ThreatScannerService`                                                                       |

- **Sinal de vida** (`HeartbeatService`): a cada 2 minutos, no endereço de `HEARTBEAT_URL`. É por ele que um serviço de fora percebe a
  queda e avisa a pessoa.
- A geração do jogo (`rpg/`) e o agente de projeto (`projects/agent/`) têm filas próprias, mais antigas.
- **O que o app muda sozinho** fica em `app_changes`, com o motivo e o jeito de desfazer.

## Tarefa: campos por contexto

A coleção `tasks` é uma só. A separação está nos tipos (`src/tasks/domain/task.types.ts`, com a lista completa e comentada), e o
`TaskRecord` que o repositório devolve junta os contextos num objeto puro.

| Contexto                                        | O que guarda                                                                                                       | Quem grava                                                                                                                                                                        |
| :---------------------------------------------- | :----------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Núcleo** (`TaskCoreContext`)                  | nome, critério de pronto, checklist, prazo (opcional), lembrete, situação, ordem no mural, recorrência e repetição | `TasksWriteService`; `TasksCompletionService` (situação e conclusão); `TasksRecurringService` e `TasksRepeatService`; `ChecklistOperationsService`; `RemindersService` (lembrete) |
| **Planejamento** (`TaskPlanningContext`)        | pomodoros, PERT, vínculo com a WBS e as ondas, EVM, tipo e modo de trabalho                                        | `TasksPertService`; a conversão da WBS e as ondas (projetos); `TasksCompletionService` (pomodoro feito e EVM)                                                                     |
| **Classificação** (`TaskClassificationContext`) | missão ou manutenção, tipo de trabalho, área da vida, âncora da rotina, estante (`shelf`) e espera por alguém      | `TasksWriteService`; `AnchorService`; `ClosingService` e `TaskArchiveService` (estante); `TaskWaitingService`                                                                     |
| **Rastreabilidade** (`TaskTraceabilityContext`) | requisitos, itens de jornada e risco                                                                               | nenhum serviço preenche (a API aceita): o vínculo vive no `Requirement`                                                                                                           |

- **Concluir tem um caminho só**, `TasksCompletionService.markAsConcluded`. A regra do checklist completo está em
  `src/tasks/domain/completion-rule.ts` e vale para qualquer tela, aviso ou sugestão; hábito não precisa do checklist. O Frontend tem a
  mesma regra em `kanbanRules.ts`, para recusar na hora: mudar uma pede mudar a outra.
- **O jogo não grava na tarefa.** `experience` e `prize` são campos antigos: só a soma da árvore de tarefas ainda lê o primeiro. A
  recompensa sai do livro-razão.

## Projeto: campos por contexto

Tipos em `src/projects/domain/project.types.ts`.

| Contexto                                    | O que guarda                                                                                            | Quem grava                                                                                                  |
| :------------------------------------------ | :------------------------------------------------------------------------------------------------------ | :---------------------------------------------------------------------------------------------------------- |
| **Núcleo** (`ProjectCoreContext`)           | nome, cor, tipo, situação, datas, ideias soltas, repositório do GitHub, tipo de trabalho e área da vida | `ProjectsService`; o ouvinte do ciclo arquiva e desarquiva                                                  |
| **Planejamento** (`ProjectPlanningContext`) | objetivo SMART, metas de curto, médio e longo prazo e metas por ano                                     | `ProjectsService` (o livro do projeto); o planejamento e o agente de projeto; `PaceService` (metas por ano) |
| **Análise** (`ProjectAnalyticsContext`)     | horas planejadas, horas trabalhadas e progresso                                                         | `ProjectStatsService`: o valor digitado em `plannedHours` é recalculado quando as tarefas ou a WBS mudam    |

`experience` e `reward` também são campos antigos.

## Frontend

Nuxt 4 em `Frontend/`. Cada sala do app é uma página em `pages/`, e o que ela faz mora em `features/`.

| Pasta                  | O que fica ali                                                                                           |
| :--------------------- | :------------------------------------------------------------------------------------------------------- |
| `features/<assunto>/`  | componentes, composables e utilitários de um assunto (`tasks`, `projects`, `day`, `hero`, `monitoring`…) |
| `stores/`              | estado do Pinia que várias salas usam: tarefas, projetos, herói, combate, alertas                        |
| `composables/api/`     | a única porta para o Backend: `apiRequest` e `useApi`, com o erro sempre em `ApiError`                   |
| `composables/live/`    | escuta o `/events/stream` e recarrega a visão avisada                                                    |
| `composables/offline/` | o que deixa o app abrir e aceitar algumas ações sem internet                                             |
| `public/sw.js`         | service worker: guarda a casca do app e mostra os avisos. Nunca guarda respostas da API                  |

**Concluir com "Desfazer".** A tarefa aparece concluída na hora, e o servidor só é avisado 6 segundos depois
(`stores/task.held.ts`), porque a conclusão rende XP e cria a próxima ocorrência, e isso não tem volta. Mexer na tarefa, encerrar o dia
ou sair confirma antes.

**Sem internet.** As leituras que montam as salas têm uma cópia no aparelho (`readCache.ts`). Check-ins, Descarga, pomodoro, distribuição
do dia e registros de bem-estar entram numa fila local (`outbox.ts`) e são enviados, na ordem, quando a conexão volta. O resto avisa que
não deu.

### O herói como ator

O app diz o que aconteceu, o ator decide a reação e o desenho só executa ([ADR-015](adr/015-hero-actor-and-stage.md)).

```mermaid
flowchart LR
  subgraph app["O que o app sabe"]
    P["Herói: nível e ganhos<br/>(stores/player)"]
    F["Foco em andamento<br/>(usePomodoro)"]
    B["Corpo e bem-estar<br/>(stores/wellbeing)"]
  end
  R["useHeroReactions"]
  S["stores/heroActor"]
  H["HeroAvatar<br/>boneco 2D"]
  WS["Backend<br/>WebSocket /combat"]
  C["stores/combat<br/>IDLE, CHARGING, FLOW_STATE, INTERRUPTED"]
  M["useCombatChoreography<br/>a sequência de golpes de cada estado"]
  A["Arena em pixel art"]
  P --> R
  F --> R
  R --> S
  S --> H
  B -- "na ficha" --> H
  WS --> C
  C --> M
  M --> A
```

O estado do combate vem do servidor. O Frontend só escolhe a animação de cada estado
([ADR-017](adr/017-phase-10-rpg-combat-and-chronicles.md), [ADR-020](adr/020-phase-10-pixel-art-direction.md)).

## Guardião e extensão

Clientes opcionais, só para Windows com Chrome ou Edge. Sem eles, o app funciona igual. Detalhes no
[README do Guardião](../Desktop/README.md) e no [da extensão](../Extension/README.md).

- **Extensão** (`Extension/`, JavaScript sem build): diz ao Guardião o domínio da aba à vista, por `http://127.0.0.1:47615`, e cobre o
  site quando ele manda. Não fala com o Backend.
- **Guardião** (`Desktop/`, Tauri 2): vê a janela ativa, compara com as fontes cadastradas e envia categoria, duração e horário. O nome do
  app ou do site só vai se a pessoa ligar essa opção, e o título da janela não sai nem fica guardado. Sem rede, os sinais esperam numa
  fila no computador.
- **Quem decide é o Backend.** Fontes, trava, passes e contratos de foco ficam em `monitoring/` e `gamification/`, e o Guardião busca a
  configuração e a aplica ([ADR-019](adr/019-os-guardian-friendly-default-and-opt-in-executioner.md),
  [ADR-027](adr/027-source-lock-opened-by-rewards.md)).

## Acesso

[ADR-025](adr/025-single-owner-session.md): o app tem um dono só, sem cadastro.

- **`AUTH_REQUIRED`** liga a exigência de sessão. No uso local ela pode ficar desligada. Na nuvem, sem ela o Backend não sobe.
- **Toda rota é fechada por padrão** (`SessionGuard`). A exceção é explícita: `@Public()` (entrada, saúde, webhook do GitHub, que
  confere a assinatura, e os botões do lembrete, que usam uma chave de uso único).
- **Navegador**: cookie `HttpOnly`. **Guardião**: credencial do aparelho, que só abre as rotas com `@GuardianDevice()`.
- **Rota nova** usa `@CurrentUser()` e não recebe `userId` do cliente.
- O WebSocket confere a sessão por conta própria, ao conectar e depois a cada minuto.

## Publicação

```mermaid
flowchart LR
  user(["Navegador"]) -- "HTTPS" --> caddy["Caddy<br/>certificado"]
  guard["Guardião"] -- "HTTPS" --> caddy
  subgraph servidor ["Servidor próprio, Docker"]
    caddy --> app["Um processo Node<br/>site pronto em /<br/>API em /api"]
  end
  app --> atlas[("MongoDB Atlas")]
  app --> gemini[("Google Gemini")]
```

Na nuvem, o Backend entrega também o site já gerado (`SITE_DIR`), e tudo vive num endereço só. No computador são dois processos: o
Frontend na 8080 e o Backend na 3000. O passo a passo está em [DEPLOY.md](DEPLOY.md), e a cópia de segurança, em [BACKUP.md](BACKUP.md).

O limite de pedidos por minuto, o cache e os avisos ao vivo ficam na memória do processo. **Rodar mais de uma cópia do app pede rever
esses três e o trabalho em segundo plano.**

## Testes e conferências

| O quê                             | Onde                                   | Comando                  |
| :-------------------------------- | :------------------------------------- | :----------------------- |
| Unidade e integração do Backend   | `Backend/tests/unit`, `integration`    | `npm test`               |
| Ponta a ponta: o servidor inteiro | `Backend/tests/e2e`                    | `npm run test:e2e`       |
| Carga                             | `Backend/tests/load`                   | `npm run test:load`      |
| Telas e composables               | `Frontend/tests/unit`                  | `npm run test:unit`      |
| Guardião e extensão               | `Desktop/src-tauri`, `Extension/tests` | `cargo test`, `npm test` |
| Fronteiras entre pastas           | `Backend/.dependency-cruiser.js`       | `npm run lint:deps`      |

Nenhum teste usa o banco real nem chama a IA: o MongoDB sobe em memória, e em `NODE_ENV=test` o Backend recusa endereço de banco que não
seja local. O GitHub roda tudo isso nos pull requests para a `main`, menos a carga; o Guardião
e a extensão, só quando mudam.

## Regras do código

- **Tipos do domínio, não documentos.** Repositórios devolvem objetos puros: `id` e `_id` em texto, datas como `Date`, sem `save()`. Na
  mudança parcial (`TaskPatch`, `ProjectPatch`), `null` apaga o campo.
- **Model só onde pode.** Fora de `repositories/`, ninguém injeta o Model de tarefa ou de projeto, e nenhum controller injeta Model. O
  `eslint.config.mjs` barra os dois.
- **Todo campo de DTO precisa de um validador** (`@IsString()`, `@IsArray()`…). O servidor remove, sem avisar, o campo que não tem.
  Teste que monta o app à mão deve usar o mesmo `ValidationPipe` do `main.ts`, com `whitelist: true`, senão não percebe.
- **Casos de uso direto.** O controller chama o serviço que faz o trabalho (`TasksWriteService`, `TaskQueryService`…). A fachada
  `TasksService` guarda só o que tem regra própria.
- **Erros.** Os do domínio (`src/shared/errors/`) viram 404, 400, 409, 429 e 502 (a IA não respondeu) no `DomainErrorFilter`. Muitos
  serviços ainda lançam as exceções do Nest, com o mesmo resultado para a tela. Ninguém lê o texto da mensagem para escolher o status.
- **Cache e avisos ao vivo** ([ADR-013](adr/013-view-cache-and-live-updates.md)). O schema com `trackChanges` avisa a cada gravação; o
  aviso derruba o cache da visão e vira um `view.updated` para a tela. Visão nova entra em `src/shared/live/views.ts`.
- **IA** ([ADR-014](adr/014-prompt-registry-and-ai-guardrails.md)). Toda chamada leva o `promptId` do registro, e toda resposta que vira
  dado é conferida antes de ser gravada. Se a IA falha, a regra local da função responde. `AiBudgetService` soma o gasto do dia:
  chamada paga que passaria do teto (`AI_DAILY_BUDGET_USD`) é recusada, e a pessoa recebe um alerta. Modelo grátis continua.
- **Variáveis de ambiente** entram no `ENV_CATALOG` (`src/config/env.ts`) e são lidas por `envString`, `envNumber` ou `envFlag`. Só
  tarefas agrupa as suas com `registerAs`.

Os desenhos por assunto (planejamento, Saguão, buscas da IA, sequências e modelo de dados) estão em
[`architecture/`](architecture/README.md).
