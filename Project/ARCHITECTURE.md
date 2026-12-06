# Arquitetura do Backend: mapa de contextos

Estado depois da Onda D da Fase 7 (dezembro de 2026). As decisões estão nas [ADR-012](adr/012-repositories-and-context-boundaries.md), [ADR-013](adr/013-view-cache-and-live-updates.md) e [ADR-014](adr/014-prompt-registry-and-ai-guardrails.md);
o plano, em [PHASE7_ARCHITECTURE_PLAN.md](PHASE7_ARCHITECTURE_PLAN.md).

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
