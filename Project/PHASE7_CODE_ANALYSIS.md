# Análise de arquitetura e clean code (antes da Fase 7)

> **Feita em:** 05/12/2026, sobre `feat/phase6-decisions` (com as mudanças ainda sem commit da Fase 6)
> **Para que serve:** achar o que a Fase 7 deve consertar além dos 14 itens do `REQUISITOS.md`. Cada achado indica
> onde entra no `PHASE7_ARCHITECTURE_PLAN.md` (seção 10 do plano).
> **Como foi medido:** script de análise estática (tamanho, dependências de construtor, `any`, acoplamento entre
> módulos, ciclos de import, arquivos sem quem importe) mais leitura dos pontos que se destacaram. Não rodei lint, `tsc`
> nem cobertura: isso é a Onda 0.

## 1. Números gerais

|                                 | Backend (`src/`) | Frontend                            |
| ------------------------------- | ---------------- | ----------------------------------- |
| Arquivos `.ts`/`.vue`           | 343              | 418 (com testes)                    |
| Linhas                          | 40.271           | 90.435 (com testes)                 |
| `any` explícito                 | 71               | 284 fora dos testes, em 75 arquivos |
| `as unknown as`                 | 51               | 28                                  |
| `eslint-disable` / `@ts-ignore` | 2 / 0            | 1 / 1                               |
| Ciclos de import                | 2                | 1                                   |
| `TODO`/`FIXME`                  | 0                | 3                                   |

O código está **limpo no varejo**: quase nada de `eslint-disable`, `@ts-ignore` ou erro engolido (nenhum `catch {}`
vazio no Backend). Os problemas estão **no atacado**: arquivos grandes demais, fronteiras entre módulos que vazam e
tipos frouxos nas bordas (respostas da API, saídas da IA).

## 2. Backend

### B-01. Regra de negócio dentro de controller (alta)

- `tasks/controllers/cpm.controller.ts` tem **1.377 linhas**. Só o `POST projects/:projectId/dependencies/auto-infer`
  vai da linha 33 à ~740: lê `process.env`, ajusta limites, orquestra a IA e grava. A busca de ciclos
  (`findCycleInDependencies`, `findCycleInDependenciesScoped`) também é privada do controller.
- `cpm.dto.ts` (614 linhas) e `cpm.interface.ts` (298) mostram o mesmo inchaço.
- `projects-core.controller.ts` e `wave-and-risk.controller.ts` injetam Model do Mongoose direto (`InjectModel('Task')`).
- `rtm.controller.ts` (484) e `wave-and-risk.controller.ts` (478, 10 dependências) vão pelo mesmo caminho.

**Proposta:** controller só traduz HTTP (valida, chama um serviço, devolve). Criar `DependencyInferenceOrchestrator` e
`DependencyCycleService` com o que hoje está no `cpm.controller`. Regra de lint: controller não injeta Model.

### B-02. Módulos que registram o schema dos outros (alta)

- `TasksModule` registra `Project`, `ProjectProgress`, `ProjectWave` e `WbsNode` no próprio `MongooseModule.forFeature`
  e os serviços de rastreabilidade (`rtm-validation`, `rtm-scope`) leem essas coleções direto. Ao mesmo tempo,
  `ProjectsModule` importa `TasksModule`. Resultado: **46 imports de `projects` → `tasks` e 11 de `tasks` → `projects`**,
  uma dependência nos dois sentidos que o Nest não vê porque passa por arquivo, não por módulo.
- `rtm-validation.service.ts` importa `pace.util` de `projects/services/strategy/utils`.

**Proposta:** cada coleção tem um módulo dono, e só ele a registra. Quem precisa de dados de outro contexto pede ao
repositório ou serviço exportado por ele, ou ouve um evento. A rastreabilidade (RTM) provavelmente é um contexto
próprio, com o planejamento como fonte. Entra na Onda B.

### B-03. A camada de IA depende do domínio (média)

`AIModule` é `@Global` e importa de `projects`: DTO de WBS, interfaces de rascunho, `drafts-validation.schema`,
`json-parser.util`, `normalizers.util`, `draft-generation-helpers.util` (**23 imports `ai` → `projects`**). E
`projects` importa de volta os serviços de IA (18). A IA deveria ser infraestrutura que o domínio usa, não o contrário.

**Proposta:** o que é regra de projeto (normalizar WBS, validar rascunho) volta para `projects`. A camada `ai` só
recebe um `promptId`, um esquema e devolve dados validados. Casa com o `PromptRegistry` (itens 9 e 10).

### B-04. `TasksService` virou fachada gigante (média)

12 dependências no construtor e dezenas de métodos que só repassam (`getStreakData` → `tasksHabitsService`,
`checkDeviationAndCreateAlert` → `tasksCompletionService`). O controller de tarefas (567 linhas) fala só com ela.

**Proposta:** os controllers chamam o serviço de caso de uso direto (`TasksCompletionService`, `TasksHabitsService`…),
e a fachada some aos poucos. Encaixa nos repositórios da Onda B.

### B-05. Configuração espalhada (média)

40 leituras de `process.env.*` fora do `main.ts` (16 em `projects`, 15 em `ai`, 5 em `tasks`), ao lado de 46 usos do
`ConfigService`. Exemplo: `CPM_DEP_INFER_CONCURRENCY` lido no meio do controller.

**Proposta:** um arquivo de configuração tipado por módulo (`registerAs`), validado com Zod na subida do app. Faltando
variável obrigatória, o app nem sobe.

### B-06. Usuário padrão repetido (média, liga com P-03)

`'default-user'` aparece escrito em `day-plan.service.ts`, `weekly-review.service.ts`, `quick-add.controller.ts`, e
como `DEFAULT_GAME_USER_ID` em `character.service.ts`.

**Proposta:** uma constante em `shared/` e, de preferência, um decorator `@CurrentUser()` que hoje devolve
`default-user` e amanhã lê o login. Quando o login chegar, muda-se um lugar só.

### B-07. Erro tratado por texto da mensagem (baixa)

`tasks.controller.ts:560` decide entre 404 e 400 com `message.includes('não encontrada')`, e o executor da IA faz o
mesmo em dois pontos (`gemini-executor.service.ts:237` e `:330`).

**Proposta:** erros de domínio com classe própria (`TaskNotFoundError`…) e um filtro de exceção global que traduz
para HTTP.

### B-08. Ciclos de import (baixa)

- `gamification/services`: `consistency` → `hp` → `character` → `consistency`.
- `tasks/services/workflow/utils`: os quatro `recurring-*.utils.ts` importam uns aos outros.

**Proposta:** no jogo, extrair o que os três compartilham (leitura de configuração e fuso do personagem) para um
`GameProfileService`. Nos utilitários de recorrência, juntar os tipos e funções básicas num arquivo de base.

### B-09. Código morto e lugar errado (baixa)

- `tasks/listeners/task-events.listener.ts` só reexporta o ouvinte de `projects` e ninguém o importa.
- Sem quem importe: `ai/utils/json-sanitizer.util.ts`, `projects/services/strategy/utils/rolling-wave-db-helpers.util.ts`
  e cinco `index.ts` de barril (`wbs/constants`, `wbs/utils`, `dependencies/utils`, `traceability/utils`, `workflow/utils`).
- `ai/services/wiki/ai-wiki.service.spec.ts` está dentro de `src/`, e todo o resto dos testes fica em `tests/`.

**Proposta:** apagar o que não tem uso (confirmando com busca de texto antes) e mover o spec.

### B-10. Tipos frouxos concentrados (baixa)

Metade dos `any` está em quatro arquivos: `wbs-conversion.interface.ts` (13), `wbs-conversion-orchestrator.service.ts`
(12), `drafts-ai.service.ts` (9), `prompt-builder.service.ts` (7). Os `as unknown as` estão concentrados no
`cpm.controller.ts` (12) e em `day-plan.service.ts`/`weekly-review.service.ts`, quase sempre convertendo documento
Mongoose.

**Proposta:** os mapeadores da Onda B eliminam a maioria dos `as unknown as`. Os `any` da WBS somem com os esquemas Zod
do item 10.

## 3. Frontend

### F-01. Dois clientes HTTP com contratos diferentes (alta)

- `useApi` (Axios, pelo plugin `$api`) **devolve `{ data, error }`** e nunca lança erro. Usado em 26 arquivos.
- `useApiFetch` (`$fetch`) **lança erro**. Usado em 12 arquivos, e devolve `fetch` com o mesmo nome do `fetch` do
  navegador (em `PertTab.vue` parece chamada nativa, mas não é).
- O endereço padrão `http://localhost:3000` está repetido no plugin, no `useApiFetch` e no `nuxt.config.ts`.

Cada tela precisa lembrar qual dos dois usa para tratar erro. **Proposta:** um cliente só (`$fetch`, que já vem com o
Nuxt, e tirar o Axios), um jeito só de tratar erro, e um módulo de API por domínio (`useTasksApi`, `useProjectsApi`,
`usePlayerApi` já existem e viram os únicos que chamam HTTP).

### F-02. Tipos da API escritos à mão (alta)

O Backend já tem Swagger (`@ApiOperation`, `@ApiResponse`), mas o Frontend redeclara os formatos à mão em `models/` e
nos componentes. Daí boa parte dos 284 `any` (`dayPlan.ts` 14, `KanbanBoard.vue` 15, `InteractiveConversionDialog.vue`
25, `ValueTab.vue` 14).

**Proposta:** gerar os tipos do Frontend a partir do OpenAPI do Backend (`openapi-typescript`) num passo de build. O
contrato quebra na compilação, não na tela. Combina com os eventos tipados e o SSE da Onda C.

### F-03. `components/shared` virou depósito de features (média)

Os maiores componentes de lá são de uma feature só: `LootLibrary.vue` (**1.407 linhas**, o maior arquivo do
Frontend), `PomodoroWidget.vue` (845), `WeeklyReviewDialog.vue` (737), `SettingsDialog.vue` (674), `QuickAddDialog.vue`
(568), `DayPlanDialog.vue`, `RewardsManager.vue`, `RewardShop.vue`, `CheckInPicker.vue`, `ProjectCyclePanel.vue`. A
própria Fase 4 definiu `features/` como o lugar disso.

**Proposta:** mover cada um para a feature dona (`features/loot`, `features/pomodoro`, `features/planning`,
`features/settings`, `features/shop`, `features/hero`). `components/shared` fica só com o que mais de uma feature usa
(campos, `NoticeHost`, `ConfirmHost`). `LootLibrary.vue` se divide em casca, busca e etiquetas, baú vazio e card (não há "equipar" na biblioteca).

### F-04. Componentes e store grandes demais (média)

Além do `LootLibrary`, passam de 600 linhas: `ProjectWavesTimeline.vue`, `FiltersPanel.vue`, `pages/index.vue`,
`RTMMatrix.vue`, `InteractiveConversionDialog.vue`, `HeroCharacterSheet.vue`, `KanbanBoard.vue`, `WaveSchedulePage.vue`,
`GeneralInfoPage.vue`, `useChest.ts`. A store `task.ts` tem 655 linhas e é importada por **50** arquivos.

**Proposta:** meta de no máximo ~400 linhas por componente, com regra de lint (`max-lines` como aviso). A store de
tarefas se divide em estado e leitura (lista, filtros) e ações (criar, mover, concluir), o que facilita ligar o SSE
da Onda C.

### F-05. Ciclo de componentes (baixa)

`WBSTreeNode.vue` ↔ `WBSTreeView.vue`. Numa árvore recursiva é esperado, desde que o nó se importe a si mesmo e não o
pai. Conferir e ajustar.

## 4. O que já está bom e deve ser mantido

- Eventos já em uso para o jogo e as estatísticas de projeto, com **idempotência no razão do jogo**.
- `GeminiExecutorService` central, com modelo de reserva e repetição, e IA sempre simulada nos testes.
- 163 specs no Backend com um harness de integração do jogo (`game-harness.ts`).
- Quase nenhum atalho de tipagem (`@ts-ignore`, `eslint-disable`) e nenhum erro engolido em silêncio.
- Frontend organizado por `features/` desde a Fase 4: falta só terminar a mudança (F-03).

## 5. Prioridade sugerida

| Achado | Gravidade | Esforço | Onda da Fase 7     |
| ------ | --------- | ------- | ------------------ |
| B-01   | alta      | médio   | B                  |
| B-02   | alta      | alto    | B                  |
| F-01   | alta      | médio   | C (antes do SSE)   |
| F-02   | alta      | médio   | C                  |
| B-03   | média     | médio   | D                  |
| B-04   | média     | médio   | B                  |
| B-05   | média     | baixo   | 0                  |
| B-06   | média     | baixo   | A (com P-03)       |
| F-03   | média     | médio   | F (nova)           |
| F-04   | média     | alto    | F (nova)           |
| B-07   | baixa     | baixo   | B                  |
| B-08   | baixa     | baixo   | A                  |
| B-09   | baixa     | baixo   | 0                  |
| B-10   | baixa     | —       | B e D (some junto) |
| F-05   | baixa     | baixo   | F (nova)           |
