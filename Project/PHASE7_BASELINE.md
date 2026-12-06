# Linha de base da Fase 7 (Onda 0)

> **Medida em:** 05/12/2026, no branch `feat/phase7-wave0` (sobre `feat/phase6-decisions`, ainda não mergeado em `main`)
> **Para que serve:** o retrato de antes da refatoração. No fim da Fase 7 tudo isto é medido de novo e comparado.

## 1. Qualidade estática

| Verificação                              | Backend                                                            | Frontend                                                            |
| ---------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------- |
| `tsc --noEmit`                           | 0 erros                                                            | não medido: `nuxi typecheck` pede `vue-tsc`, que não está instalado |
| ESLint                                   | 0 erros, 0 avisos                                                  | não medido                                                          |
| dependency-cruiser (`npm run lint:deps`) | 8 avisos: 5 ciclos nos utilitários de recorrência (B-08), 3 órfãos | —                                                                   |
| Testes                                   | 163 suítes, 1.568 testes, todos passando (~6 min com cobertura)    | 117 arquivos, 1.383 testes, todos passando (~4 min)                 |

Dos 3 órfãos do dependency-cruiser, `gantt.dto.ts` e `evm.dto.ts` são usados só como tipo (falso positivo) e
`json-sanitizer.util.ts` foi apagado nesta onda.

## 2. Cobertura do Backend

| Pasta          |    Linhas |     Ramos |
| -------------- | --------: | --------: |
| `ai`           |     89,3% |     77,5% |
| `gamification` |     95,7% |     84,7% |
| `player`       |     94,7% |     96,6% |
| `pomodoro`     |      100% |      100% |
| `projects`     |     94,2% |     79,3% |
| `settings`     |      100% |      100% |
| `tasks`        |     94,7% |     76,0% |
| `templates`    |      100% |     98,4% |
| **Total**      | **93,9%** | **78,7%** |

Instruções: 92,8%. Funções: 90,2%.

**A meta do item 12 (85%) já está batida.** Esta onda travou o piso decidido em P-05 no `jest` do `package.json`
(`coverageThreshold`: linhas e instruções 85%, ramos 75%): se a cobertura cair abaixo disso, `npm run test:cov` falha.
O trabalho do item 12 passa a ser **não deixar cair** durante a refatoração e subir os ramos de `tasks` (76%) e `ai`
(77,5%), os mais perto do piso.

Arquivos grandes com menos cobertura: `pert-ai.service.ts` (74%), `rtm-crud.service.ts` (75%),
`checklist-ai.service.ts` (75%), `cache.service.ts` (81%), `checklist-operations.service.ts` (84%),
`tasks.service.ts` (85%).

## 3. Desempenho das leituras pesadas

`npm run load:baseline` contra o backend local ligado ao **Atlas de uso real**, carga leve de propósito (2 conexões,
4 s por rota, só GET). Projeto medido: o de mais tarefas (53).

| Rota                 | p50 (ms) | p97,5 (ms) | req/s | KB/resposta |
| -------------------- | -------: | ---------: | ----: | ----------: |
| `GET /tasks` (mural) |      109 |        213 |  17,5 |          86 |
| `GET /projects`      |       38 |        130 |  43,8 |           3 |
| Gantt                |      199 |        830 |   7,3 |          40 |
| PERT (diagrama)      |      114 |        401 |  14,8 |          38 |
| Caminho crítico      |      203 |        431 |   7,5 |          33 |
| Ficha do personagem  |  **650** |        820 |   2,5 |           3 |
| Plano do dia         |      129 |        166 |  15,3 |           5 |
| Revisão semanal      |      169 |        541 |   8,5 |           1 |
| Painel de hábitos    |       52 |        107 |  35,3 |           1 |

**Candidatas a projeção (Onda C), pela ordem:**

1. **Ficha do personagem**: a mais lenta (650 ms) e a mais aberta, porque aparece em toda tela. Recalcula o razão
   do jogo a cada pedido.
2. **Gantt** e **caminho crítico**: ~200 ms de mediana e cauda de até 830 ms.
3. `GET /tasks` devolve **todas** as tarefas (86 KB). Não precisa de projeção: falta paginar ou filtrar por tela.
   Fica anotado para a Onda C.

O Atlas soma a latência da rede em cada consulta, então os números absolutos valem só para comparar com a mesma
medição no fim da fase (mesmo projeto: `LOAD_PROJECT=<id>`).

## 4. Inventário de eventos

| Evento                    | Quem emite                             | Quem ouve                                                          |
| ------------------------- | -------------------------------------- | ------------------------------------------------------------------ |
| `task.created`            | `write.service`                        | projetos (estatísticas)                                            |
| `task.bulk_created`       | `write.service`                        | projetos                                                           |
| `task.updated`            | `write.service`                        | projetos                                                           |
| `task.deleted`            | `write.service`, `recurring.service`   | projetos                                                           |
| `task.completed`          | `completion.service`                   | projetos, jogo (XP)                                                |
| `task.progress_updated`   | `completion.service`, `tasks.service`  | projetos (também escuta `task.progressUpdated`, que ninguém emite) |
| `task.recurring_skipped`  | `completion.service`                   | jogo (razão, protege o streak)                                     |
| `task.status_moved`       | **ninguém**                            | projetos (também escuta `task.statusMoved`, que ninguém emite)     |
| `pomodoro.session_logged` | `pomodoro.service`                     | jogo                                                               |
| `settings.updated`        | `settings.service`                     | jogo (perdoa HP e streak até ontem)                                |
| `cycle.closed`            | `cycles.service` (`emitAsync`, espera) | projetos (arquiva)                                                 |
| `cycle.reopened`          | `cycles.service` (`emitAsync`, espera) | projetos (desarquiva)                                              |
| `character.checked_in`    | `character.service`                    | **ninguém**                                                        |
| `game.reward_granted`     | `game-ledger.service`                  | **ninguém**                                                        |
| `game.level_up`           | `game-ledger.service`                  | **ninguém**                                                        |

Para a Onda A: mover no kanban **não emite evento** (o `TaskMoved` pedido no item 1 não existe hoje). Três eventos
do jogo não têm ouvinte: são candidatos naturais ao SSE da Onda C. Dois nomes escutados nunca são emitidos.

## 5. Acesso direto ao banco (`InjectModel`)

**`Task` (27 pontos):**

- Fora do módulo de tarefas (13): `gamification/services/{backfill,character,cycles,hp}.service.ts`,
  `projects/controllers/projects-core.controller.ts`, `projects/projects.service.ts`,
  `projects/services/execution/project-stats.service.ts`, `projects/services/planning/{day-plan,weekly-review}.service.ts`,
  `projects/services/strategy/{rolling-wave,wave-detailing}.service.ts`,
  `projects/services/visualization/{gantt,pert-diagram}.service.ts`.
- Dentro do módulo de tarefas (14): o repositório `mongoose-task.repository.ts` e mais 13 serviços que não passam
  por ele: `analysis/pert`, `dependencies/hierarchy`, `intelligence/{ai-suggestions,ai-suggestions-runner,checklist,checklist-operations,feedback}`,
  `monitoring/{deviation-detection,habits}`, `traceability/rtm-validation`, `workflow/{completion,recurring,write}`.

**`Project` (16 pontos):** `gamification/services/cycles.service.ts`, `projects/controllers/wave-and-risk.controller.ts`,
`projects/listeners/cycle-events.listener.ts`, `projects/projects.service.ts`,
`projects/services/calendar/calendar-waves.service.ts`, `projects/services/execution/{project-stats,risk-project,risk-response,study-session}.service.ts`,
`projects/services/planning/{day-plan,weekly-review}.service.ts`, `projects/services/strategy/{pace,yearly-goal-suggestion}.service.ts`,
`projects/services/visualization/{gantt,pert-diagram}.service.ts` e `tasks/services/workflow/write.service.ts`.

Esta é a lista de trabalho do item 6 (Onda B).

## 6. Bugs encontrados pelos testes de caracterização

`Backend/tests/integration/task-lifecycle.characterization.spec.ts` sobe o app inteiro contra um MongoDB em memória e
testa por HTTP. Na primeira versão (13 testes), os marcados **BUG ATUAL** travavam estes bugs de propósito. **Os quatro
foram corrigidos em 05/12/2026** e os testes passaram a exigir o comportamento certo (16 testes).

| #   | Bug                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Gravidade |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------- |
| 1   | **Hábitos recorrentes quebrados.** Criar hábito (`POST /tasks/habit/create`) responde 500 e grava só o modelo, sem ocorrência. Concluir ou pular uma ocorrência grava a ação, mas responde 500 e não cria a próxima. Causa: `assembleOccurrencePayload` faz `...task` num documento Mongoose, que não traz os campos como propriedades próprias, e a ocorrência sai sem nome. No banco real há um hábito ("Teste", 18/11/2026) sem nenhuma ocorrência. | **alta**  |
| 2   | Concluir um hábito **arrastando para "done"** não agenda a próxima ocorrência nem com o bug 1 corrigido: só a rota `PATCH /tasks/:id/conclude` passa pelo `TasksService.markAsConcluded`, que agenda.                                                                                                                                                                                                                                                  | média     |
| 3   | Tarefa **sem projeto** concluída (por arrasto ou pela rota) fica `isConcluded: true` com `status: 'todo'`: `updateTaskToConcludedStatus` só põe `done` quando há projeto.                                                                                                                                                                                                                                                                              | média     |
| 4   | `POST /projects` só com os campos que o DTO exige responde **500**: o schema exige cor, datas, metas, status, experiência e recompensa, e o DTO não.                                                                                                                                                                                                                                                                                                   | baixa     |

**Correções (05/12/2026):**

1. occurrenceSourceFields (em
   ecurring.utils.ts) converte o documento com oObject() e tira _id, createdAt e
   __v antes de montar a ocorrência. O teste unitário antigo passava porque usava um objeto simples; agora há um com
   documento Mongoose de verdade.
2. O serviço de conclusão (completion.service.ts) agenda a próxima ocorrência dentro do próprio markAsConcluded,
   então vale para a rota e para o arrasto. A fachada TasksService deixou de agendar (seria em dobro). A Onda A leva
   isso para um ouvinte.
3. updateTaskToConcludedStatus põe done sempre. Sem projeto, a ordem em "done" conta entre as tarefas soltas.
4. MongooseValidationFilter (common/filters/, registrado no AppModule): erro de validação ou de tipo do Mongoose
   responde 400 com a lista do que falta. Também vale para id inválido (CastError).

**Dado antigo:** o hábito "Teste" (18/11/2026) continua no banco só como modelo, sem ocorrência. A correção não cria
ocorrências para trás. Para ele voltar ao mural, basta recriá-lo pelo app.

## 7. O que esta onda mudou no código

- **Configuração (B-05):** `src/config/env.ts` com `envString`, `envNumber`, `envFlag` e `isTestEnv`, o catálogo
  `ENV_CATALOG` (todas as variáveis que o código lê) e `validateEnv`, que substituiu o Joi no `ConfigModule`. Faltando
  `MONGODB_URI`, o app não sobe. Número inválido e variável do projeto que ninguém lê viram aviso no log. Não sobrou
  nenhum `process.env` fora desse arquivo. Duas diferenças pequenas: os interruptores aceitam `on` em todos os lugares
  (alguns só aceitavam `1`, `true` e `yes`), e número inválido em `CPM_DEP_INFER_*` e `ROLLING_WAVE_DAILY_CAPACITY_HOURS`
  passa a usar o padrão em vez de virar `NaN`.
- **Variáveis do `.env` local que nenhum código lê** (o aviso vai aparecer na subida): `WBS_DETAILS_SLICE_CONCURRENCY`,
  `WBS_DISABLE_MONOTONY_FIX`, `WBS_LEAF_CONCURRENCY`, `WBS_MAX_PER_CALL_WITH_PLAN`, `WBS_PREFERRED_POMODOROS`.
- **Código morto (B-09):** apagados a reexportação `tasks/listeners/task-events.listener.ts`, `ai/utils/json-sanitizer.util.ts`
  e `projects/services/strategy/utils/rolling-wave-db-helpers.util.ts` (só os próprios testes os usavam), os seis
  barris sem uso e a pasta `shared/domain/interfaces` (nunca importada). Também saiu `src/ai/services/wiki/ai-wiki.service.spec.ts`,
  cópia antiga que o Jest nem rodava (a versão viva está em `tests/unit/ai/services/wiki/`).
- **Cobertura:** piso no `jest` (85/85/75).
- **Carga:** `scripts/load/baseline.js` e `npm run load:baseline`.
- **Caracterização:** `tests/integration/task-lifecycle.characterization.spec.ts`.

## 8. O que ficou para depois

- `vue-tsc` no Frontend, para medir os tipos (precisa instalar um pacote).
- Os dados de `src/ai/data/` (`knowledge-graph.html`, `knowledge-graph.json`, `vector-index.json`, ~1,5 MB) são lidos
  pelo serviço de wiki em tempo de execução, mas são artefatos gerados por script e moram dentro de `src/`. Mover para
  uma pasta de dados entra junto com B-03 (Onda D).
- `tests/projects/` está fora de `tests/unit/` e `tests/integration/`: arrumar quando a Onda B mexer nesses testes.
- O WBS ainda tem o próprio `config.service.ts` lendo variáveis via `getNumericEnv`. Ele passa pelo `env.ts`, mas
  agrupar a configuração por módulo (`registerAs`) fica para a Onda B.
