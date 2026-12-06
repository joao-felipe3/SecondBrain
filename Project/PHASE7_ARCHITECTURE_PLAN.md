# Plano de implementação: Fase 7 (Feature Freeze II: EDA, DDD e CQRS)

> **Criado em:** 05/12/2026
> **Requisitos:** `REQUISITOS.md`, seção "Fase 7" (14 itens)
> **Estado:** decisões P-01 a P-06 (seção 9) **aceitas em 05/12/2026**. **Onda 0 feita em 05/12/2026** (branch `feat/phase7-wave0`), resultados em `PHASE7_BASELINE.md`; falta só o merge da Fase 6.
> **Estimativa do REQUISITOS:** 3 a 4 sprints (~140h)

## 0. Regra da fase

É um **congelamento de funcionalidades**: nada novo para o usuário. Cada onda é uma refatoração em que o app se comporta
igual antes e depois, e os testes provam isso. A única mudança visível prevista é a tela se atualizar sozinha quando os
dados mudam (item 8, SSE).

**Pré-requisito:** fechar o QA da Fase 6 e fazer o merge de `feat/phase6-decisions` **antes** de começar. A Fase 7 mexe
nos mesmos arquivos que ainda estão com mudanças pendentes (`cycles.service.ts`, `project.schema.ts`,
`cycle-events.listener.ts`, `game.events.ts`), e refatorar por cima de trabalho sem commit gera conflito.

## 1. Decisões de arquitetura

| Tema                  | Proposta                                                                                                                                                                                                                                                                              |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Barramento de eventos | Manter o **EventEmitter2 em processo**, que já está em uso, atrás de uma interface `DomainEventBus`. O backend roda num processo só, então o Redis PubSub só traria ganho com mais de uma instância. Ele fica como adaptador opcional atrás da mesma interface, desligado por padrão. |
| Redis                 | **Opcional, com reserva em memória**, como o `CacheService` do WBS já faz hoje. O app continua funcionando sem Redis instalado.                                                                                                                                                       |
| Segmentar os schemas  | **Separar no código, não no banco.** Cada contexto ganha o próprio tipo, mapeador e repositório, e a coleção `tasks`/`projects` fica igual. Assim não há migração de dados. Separar em subdocumentos ou coleções fica para depois, só onde a medição mostrar ganho.                   |
| Projeções (CQRS)      | **Medir antes.** Só vira projeção o GET que a linha de base (Onda 0) mostrar lento. Cada projeção pode ser reconstruída do zero por um script.                                                                                                                                        |
| Atualização ao vivo   | Um **fluxo SSE por usuário** que só avisa "a visão X mudou". O Frontend busca de novo o que precisa, sem receber os dados pelo fluxo.                                                                                                                                                 |
| IA                    | Testes sempre com o executor simulado, como hoje. Uma rodada manual de fumaça por prompt no fim, no modelo gratuito (créditos do Gemini são finitos).                                                                                                                                 |
| Documentação          | `ARCHITECTURE.md` novo em `Project/`, com diagramas C4 em Mermaid. Cada decisão grande vira um ADR (007 em diante), no padrão do `adr/006`.                                                                                                                                           |

## 2. O que já existe e será reaproveitado

| Necessidade                 | O que há hoje                                                                                                                                                                                                                                                                              |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Barramento de eventos       | `@nestjs/event-emitter` instalado e em uso. Emissores: `write.service.ts` (`task.created`, `task.updated`, `task.deleted`, `task.bulk_created`), `completion.service.ts` (`task.completed`, `task.progress_updated`, `task.recurring_skipped`), Pomodoro, Settings, ciclos, razão do jogo. |
| Gamificação por evento      | `game-events.listener.ts` já dá XP em `task.completed`, `pomodoro.session_logged` e `task.recurring_skipped`, com chave de idempotência no razão. **O item 2 está quase pronto.**                                                                                                          |
| Projetos por evento         | `projects/listeners/task-events.listener.ts` recalcula estatísticas do projeto em 7 eventos de tarefa.                                                                                                                                                                                     |
| Repositório e mapeador      | `tasks/interfaces/task-repository.interface.ts`, `mongoose-task.repository.ts` e `tasks/mappers/task.mapper.ts` existem, mas só o `TasksService` usa. Há **27** `InjectModel('Task')` e **16** `InjectModel('Project')` espalhados pelos serviços.                                         |
| Cache Redis                 | `projects/services/wbs/shared/cache.service.ts`: Redis opcional (`REDIS_URL`) com reserva em memória. Só o WBS usa.                                                                                                                                                                        |
| SSE                         | Só `GET /tasks/ai-suggestions-stream`, e o Frontend não consome (nenhum `EventSource`).                                                                                                                                                                                                    |
| Prompts                     | 17 arquivos em `ai/prompts/` e o `GeminiExecutorService` central. Exceção: `ai-wiki.service.ts` cria o próprio cliente Gemini e escreve o prompt dentro do serviço.                                                                                                                        |
| Validação de saída da IA    | Zod instalado (v4), usado só em `dependency-ai.service.ts` e `drafts-validation.schema.ts`. O resto usa `extractJsonObject` e checagens manuais.                                                                                                                                           |
| Testes                      | 163 specs no Backend (Jest), `game-harness.ts` para integração do jogo. **Não há medição de cobertura registrada** nem limite no `jest` do `package.json`.                                                                                                                                 |
| Teste de carga              | `autocannon` instalado, **sem nenhum script**.                                                                                                                                                                                                                                             |
| Documentação de arquitetura | **Não há `ARCHITECTURE.md`**, só `Project/adr/006-diegetic-ui-architecture.md`.                                                                                                                                                                                                            |

**Problemas encontrados no levantamento**, que a fase deve resolver:

- **Nomes de evento duplicados:** `task.statusMoved` e `task.status_moved`, `task.progressUpdated` e `task.progress_updated` (o ouvinte de projetos escuta os dois).
- **Eventos carregam o documento Mongoose inteiro** (`TaskCompletedEvent(updatedTask, …)`), o que prende os ouvintes ao formato do banco.
- **Eventos sem `userId`:** o jogo usa `DEFAULT_GAME_USER_ID`. `Task` e `Project` não têm `userId` no schema.
- **Alerta de desvio síncrono:** `markAsConcluded` chama `checkDeviationAndCreateAlert` no meio da requisição (`completion.service.ts:55`).
- **Falha de ouvinte some:** os ouvintes só registram o erro no log, sem nova tentativa nem registro para reprocessar.

## 3. Onda 0: linha de base (~10h)

Medir antes de mexer, para provar no fim que nada piorou.

- [ ] QA da Fase 6 fechado e `feat/phase6-decisions` mergeado em `main`
- [x] Rodar `jest --coverage` no Backend e registrar os números por pasta (`tasks`, `projects`, `gamification`, `ai`, `settings`, `pomodoro`)
- [x] Scripts `autocannon` em `Backend/scripts/load/` para os GETs pesados: Gantt, PERT, X-Matrix, ficha do jogo, mural (`GET /tasks`). Registrar p50, p95 e requisições/s
- [x] Inventário de eventos (nome, quem emite, quem ouve, campos) numa tabela, que vira a base do catálogo da Onda A
- [x] Inventário dos 27 + 16 acessos diretos ao Model de `Task` e `Project`, agrupados por módulo
- [x] **Testes de caracterização** dos fluxos que vão mudar, travando o comportamento atual: concluir tarefa (XP, estatísticas do projeto, alerta de desvio, próxima ocorrência recorrente), mover status, pular hábito, encerrar e reabrir ciclo

## 4. Onda A: arquitetura orientada a eventos (itens 1 a 3, ~30h)

### Item 1: barramento interno

- [x] Catálogo tipado em `Backend/src/shared/events/`: constantes de nome e uma classe por evento (`TaskCreated`, `TaskCompleted`, `TaskMoved`, `TaskUpdated`, `TaskDeleted`, `TaskProgressUpdated`, `TaskRecurringSkipped`, mais os de Pomodoro, Settings, ciclo e jogo). `catalog.ts` (`DomainEvents`, `DomainEventMap`) e as classes em `task`/`game`/`pomodoro`/`settings.events.ts`; os arquivos antigos de evento foram apagados
- [x] Envelope comum: `eventId`, `occurredAt`, `userId` (padrão `default-user` até o login) e `version` (classe base `DomainEvent`)
- [x] Carga útil com **ids e um retrato simples** (objeto puro), nunca o documento Mongoose. O construtor aceita o documento e guarda `toObject()`; a criação em lote leva só os ids
- [x] Um nome só por evento: tirar `task.statusMoved` e `task.progressUpdated` e ajustar emissores e ouvintes. Mover no mural agora emite `task.status_moved` (antes não emitia nada)
- [x] Interface `DomainEventBus` (`publish`, `publishAndWait`) com implementação sobre o EventEmitter2. Adaptador Redis PubSub atrás de uma chave de configuração, desligado (`EVENTS_REDIS_PUBSUB`; só publica no canal `domain-events`, nada volta do Redis para o processo)
- [x] Trocar todos os `eventEmitter.emit('...')` pelo barramento tipado. Os ouvintes usam `@OnDomainEvent`; um teste falha se aparecer `EventEmitter2`, `@OnEvent` ou `.emit(` fora de `shared/events`
- [x] Registro de falhas de ouvinte: coleção `event_failures` (evento, ouvinte, erro, tentativas) e um comando para reprocessar: `npm run events:replay` (`-- --list` só lista). Reprocessa só o ouvinte que falhou e desiste na 5ª tentativa
- [x] Testes: catálogo (todo evento tem ao menos um ouvinte ou é marcado como só auditoria), envelope e reprocessamento

### Item 2: gamificação, XP e streaks por ouvinte

- [x] Confirmar que `TasksService` e os serviços de `workflow/` não chamam nada do jogo diretamente (nenhum import de `gamification` em tarefas, pomodoro, configurações ou projetos)
- [x] Tirar de `write.service.ts` o cálculo de `prize` e `experience` da tarefa (linhas 164 e 192) e levá-lo para o contexto de gamificação. A tarefa passa a guardar só prioridade e dificuldade, e a recompensa sai do jogo. O jogo já calculava o XP dos fatos da tarefa, então nada mudou nele. A contribuição de valor (hierarquia e aba Valor) passou a usar `taskValueWeight` (mesma conta, feita na leitura), e os cartões do mural deixaram de mostrar `EXP & Coins`
- [x] Decidir de quem é o streak de hábito: hoje há `habits.service.ts` (`getStreakData`, no módulo de tarefas) e `consistency.service.ts` (no jogo). Deixar um dono só e o outro lendo dele. **Decisão:** não é a mesma medida. `getStreakData` é a sequência de UM hábito (ocorrências seguidas, dono: tarefas); `consistency` é a sequência de DIAS do jogo (qualquer ação no dia, pulo de hábito protege; dono: gamificação, lendo do razão). Nenhum recalcula o do outro
- [x] Ouvintes do jogo recebem o evento novo (sem documento Mongoose) e continuam idempotentes
- [x] Teste de integração no `game-harness`: concluir, pular e focar dão o mesmo XP e streak de antes (os testes do jogo passam sem mudança, agora pelo barramento)

### Item 3: alertas de desvio (EVM) e histórico de hábitos por ouvinte

- [x] `DeviationAlertListener` em `task.completed` e `task.progress_updated`, no lugar da chamada síncrona em `markAsConcluded`. `POST /tasks/:id/check-deviation` continua existindo e chama o mesmo serviço
- [x] `RecurringHabitListener` em `task.completed`: marcar `recurringState` e agendar a próxima ocorrência (hoje em `handleTaskCompletion`, chamado de `tasks.service.ts:157`). Também em `task.recurring_skipped`
- [x] Atenção à ordem: o Frontend espera a próxima ocorrência logo depois de concluir. Usar `publishAndWait` nesse caso ou ajustar o Frontend para buscar de novo (decidir na hora, com teste). **Decisão:** `publishAndWait`; o ouvinte do hábito é `async: false` e os outros (XP, projeto, desvio) seguem depois da resposta
- [x] Testes: concluir uma tarefa atrasada cria o alerta, concluir um hábito cria a próxima ocorrência, e a falha de um ouvinte não desfaz a conclusão

## 5. Onda B: bounded contexts e repositórios (itens 4 a 6, ~40h)

### Mapa de contextos

- [x] Tabela de **dono de cada campo** de `Task` e `Project` no [`ARCHITECTURE.md`](ARCHITECTURE.md). Proposta para a tarefa:
  - `TaskCore`: nome, descrição, definição de pronto, checklist, prazo, status, ordem no kanban, projeto, tarefa-mãe, recorrência, datas
  - `TaskPlanningContext`: PERT, pomodoros planejados e feitos, WBS, onda, marco, dependências, EVM, modo cognitivo e contexto
  - `TaskGamificationContext`: experiência e prêmio (ou nada, se o item 2 levar isso para o jogo)
  - Rastreabilidade (`requirementIds`, `journeyItemIds`, `rtmRisk`) fica num quarto contexto ou dentro do planejamento: decidir no mapa
  - **Feito:** a rastreabilidade virou quarto contexto (e módulo próprio, B-02). O contexto do jogo ficou vazio:
    `experience` e `prize` são legado (P-06) e os mapeadores não os leem nem gravam
- [x] Proposta para o projeto:
  - `ProjectCore`: nome, descrição, cor, tipo, status, datas, ideias, arquivamento por ciclo
  - `ProjectPlanningContext`: objetivo SMART, horas planejadas, metas curta/média/longa, metas anuais, ondas
  - `ProjectAnalyticsContext`: progresso, horas trabalhadas, experiência, recompensa (todos calculados)
  - **Feito, com dois ajustes:** `plannedHours` ficou em análise (as estatísticas o recalculam), e experiência e
    recompensa saíram (legado, P-06)

### Itens 4 e 5: tipos e mapeadores por contexto

- [x] Tipos de domínio puros (sem Mongoose) para cada contexto
- [x] Mapeadores estritos documento → contexto e contexto → atualização parcial, a partir do `task.mapper.ts` que já existe
- [x] Testes dos mapeadores com documentos antigos (campos faltando) e novos

### Item 6: repositórios

- [x] Ampliar `ITaskRepository` e criar `IProjectRepository`, devolvendo tipos de domínio, nunca documentos (classes
      abstratas `TaskRepository` e `ProjectRepository`, com suíte de contrato contra Mongo e memória)
- [x] Migrar os 27 + 16 acessos diretos, **um módulo por PR**: `tasks/workflow`, `tasks/monitoring`, `tasks/traceability`, `projects/execution`, `projects/strategy`, `projects/wbs`, `gamification`, `ai`. Saiu num commit só, com a suíte inteira verde a cada passo
- [x] Acabar com `task.save()` dentro de serviço: escrita só pelo repositório
- [x] Regra de lint (`no-restricted-syntax` ou `no-restricted-imports`) que proíbe `InjectModel('Task')` e `InjectModel('Project')` fora de `repositories/`
- [x] Testes de serviço passam a simular o repositório, não o Model

## 6. Onda C: CQRS e projeções de leitura (itens 7 e 8, ~30h)

Depende da Onda A (eventos tipados) e, de preferência, da B (repositórios).

### Item 7: projeções

Medido antes de construir (06/12/2026), e a medição mudou o desenho ([ADR-013](adr/013-view-cache-and-live-updates.md)):

- [x] Escolher pelos números da Onda 0. A **ficha** faz 32 consultas em sequência e grava a cada leitura (acertos
      do dia), então uma cópia mostraria HP e streak velhos: virou leitura em paralelo, de ~1.050 ms para ~355 ms
      (20 ms por consulta, Mongo local). **Gantt, PERT e caminho crítico** entram no cache por etiqueta (item 8)
- [x] ~~Coleções `read_*` mantidas por ouvintes~~: não feito. Os eventos não cobrem toda gravação (as ondas são
      gravadas direto por dez serviços), e a projeção ficaria velha sem aviso. No lugar, a gravação avisa (plugin
      `trackChanges` nos schemas) e o cache cai na hora
- [x] ~~`npm run projections:rebuild`~~: sem coleção gravada, não há o que reconstruir
- [x] GET lê o cache; sem leitura válida, calcula, guarda e responde. Erro não fica guardado
- [x] Teste de consistência: o Gantt guardado é igual ao calculado na hora, antes e depois de uma gravação
      (`tests/e2e/live-updates.e2e-spec.ts`)
- [ ] Achado: o Frontend não chama as rotas do Gantt, do diagrama PERT e do caminho crítico (só o script de carga).
      As telas de projeto leem `/pace`, `/schedule` e `/dependency-map`. Medir essas no fim da fase

### Item 8: cache seletivo e SSE

- [x] `CacheService` em `shared/cache/` (Redis opcional, reserva em memória), com validade por chave
- [x] Invalidação por etiqueta (`ViewCache`): contador em memória por etiqueta, então a leitura seguinte já recalcula.
      Por ora só etiquetas de visão (`view:gantt`…): a maioria das gravações é por id e não diz o projeto
- [x] `GET /events/stream` (SSE) por usuário: `ready`, `{ type: 'view.updated', view, projectId?, origin? }`, batimento a
      cada 25 s; o Nest fecha a assinatura quando o cliente sai. Gravações de 150 ms viram um aviso por visão
- [x] Frontend: `composables/live/useLiveUpdates.ts` com `EventSource`, espera de 1 s a 30 s para reconectar e busca
      única de tudo ao voltar; `liveStores.ts` liga mural, projetos e ficha
- [x] Frontend: a aba manda `X-Client-Id` nas gravações (nos dois clientes HTTP) e ignora o aviso que ela causou
- [x] Testes: Backend (plugin, junção, fluxo, e2e com o Nest) e Frontend (reconexão, aba de origem, qual store busca)
- [ ] QA visual: abrir o app em duas janelas, concluir uma tarefa numa e ver a outra se atualizar (usa o banco de
      verdade; fica para o usuário)

## 7. Onda D: pipeline de IA e guardrails (itens 9 a 11, ~20h)

Não depende das ondas A a C e pode andar em paralelo depois da Onda 0.

### Item 9: `PromptRegistry`

- [x] Registro com `id`, `version`, modelo preferido, montagem do texto e esquema de saída (`src/ai/registry/`, 37 prompts)
- [x] Migrar os 17 arquivos de `ai/prompts/` para o registro, sem mudar o texto dos prompts. Tudo na versão 1; `buildRetryPrompt` e `buildAntiRepetitionBlock` ficaram fora (são pedaços somados a outro prompt)
- [x] `ai-wiki.service.ts` passa a usar o `GeminiExecutorService` e o registro (hoje tem cliente e prompt próprios)
- [x] O executor recebe `promptId` e registra `promptId@version` em cada chamada, para saber qual versão gerou cada resultado. Um teste falha se alguma chamada não levar o id
- [x] Teste: todo prompt do registro tem esquema de saída e todos os ids são únicos

### Item 10: guardrails com Zod

- [x] Um esquema Zod por saída de IA (hoje há só 2), no próprio registro
- [x] Saneamento: limite de tamanho, texto sem HTML, enums fechados, números dentro da faixa
- [x] Saída inválida: uma nova tentativa com o erro anexado ao prompt e, se falhar de novo, a regra local que cada funcionalidade já tem como plano B. Entrou em Quick Add, PERT, próximos passos, fatias, metas anuais e riscos; os fluxos com parser tolerante ou nova tentativa própria (rascunhos, WBS, dependências, RTM, checklists) só passam o id; o plano do dia entrou no caminho validado em 06/12 (D-05), para não dobrar as chamadas (ADR-014)
- [x] Testes com saídas quebradas de verdade (JSON cortado, campo a mais, texto em vez de número)

### Item 11: `ContextWindowManager`

- [x] Estimativa de tokens (heurística por caracteres, com `countTokens` do SDK quando disponível)
- [x] Orçamento por prompt no registro e corte do histórico: mantém instruções e as últimas mensagens, resume ou descarta as antigas
- [x] Usar no chat de definição de projeto (Catchball, Fase 1) e em toda chamada com histórico. O checklist com histórico recebe o histórico já resumido num texto só, montado fora da IA: ficou só com o orçamento no log
- [x] Testes: histórico longo nunca passa do orçamento e as instruções nunca são cortadas

## 8. Onda E: qualidade e documentação (itens 12 a 14, ~15h, contínua)

- [x] **Item 12:** subir a cobertura do Backend para 85%+ e travar com `coverageThreshold` no `jest` do `package.json`, para o CI falhar se cair. Medido em 06/12 depois da Onda D: linhas 95,1%, instruções 93,8%, funções 91,8%, ramos 79,2%. O limite agora cobre funções (85%) e o `analyze.yml` usa os mesmos números (estava em 80/50/75/80)
- [x] **Item 13:** teste de carga do barramento (rajada de 500 conclusões), concorrência nas projeções (duas conclusões no mesmo projeto ao mesmo tempo) e SSE com vários clientes. Comparar com a linha de base
  - Em `Backend/tests/load/` (`npm run test:load`, ~1,5 min, fora da suíte comum). Sobe o app inteiro contra um Mongo em memória e fala por HTTP. Os números saem em `tests/load/results.json`
  - **Achado e conserto:** `incrementHoursWorked` lia, somava e gravava. Com conclusões ao mesmo tempo as horas se perdiam: 500 conclusões deixavam o projeto em 2,6%, e no teste de 20 pares simultâneos nem todos os projetos chegavam a 100%. Agora a soma é feita no banco num passo só (`ProjectRepository.addHoursWorked`), e o recálculo do progresso roda um por vez por projeto, com os pedidos que chegam juntos dividindo o mesmo recálculo
  - Medido em 06/12 (Mongo em memória, 50 conclusões em paralelo): antes 9 req/s, p50 6.143 ms, p95 6.720 ms; depois 79 req/s, p50 553 ms, p95 680 ms, todos os 500 eventos tratados em 10,2 s, zero falhas de ouvinte. SSE: 100 clientes recebem o aviso em ~195 ms (p95 199 ms); 100 gravações seguidas viram 2 avisos por cliente; ao fechar, nenhum assinante fica pendurado
  - A linha de base (`PHASE7_BASELINE.md`) mediu GETs contra o Atlas, então os números não se comparam direto. Rodar a carga contra uma cópia do Atlas fica para o usuário (a rodada da noite não aponta testes para o Atlas)
- [x] **Item 14:** `Project/ARCHITECTURE.md` com C4 em Mermaid (contexto, contêineres, componentes do Backend), catálogo de eventos e mapa de bounded contexts. O catálogo diz quem publica e quem ouve cada um dos 15 eventos, conferido com o código em 06/12
- [x] ADRs: 007 barramento de eventos, 008 contextos e repositórios, 009 projeções e SSE, 010 `PromptRegistry` e guardrails. Os números 007 a 010 já estavam em uso (Fases 3 a 5), então saíram como [ADR-011](adr/011-domain-events-bus.md), [ADR-012](adr/012-repositories-and-context-boundaries.md), [ADR-013](adr/013-view-cache-and-live-updates.md) e [ADR-014](adr/014-prompt-registry-and-ai-guardrails.md)
- [x] Atualizar o `REQUISITOS.md`. Nos itens só de Backend, marcar Protótipo e Frontend como "não se aplica". Usei "—", como nas fases anteriores. O QA ficou 🟡 no item 8 (falta o QA visual com duas janelas) e nos itens 9 a 11 (falta a rodada com a IA de verdade)

## 9. Ordem, PRs e decisões

**Ordem:** Onda 0 → A → B → C. As Ondas D e F podem correr em paralelo depois da 0. A Onda E acompanha todas e fecha a fase.
Um PR por onda (a B em vários, um por módulo), cada um com os testes de caracterização verdes.

**Decisões (todas aceitas em 05/12/2026 conforme a recomendação):**

| #    | Pergunta                                                                                  | Decisão                                                                                        |
| ---- | ----------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| P-01 | Redis passa a ser obrigatório?                                                            | Não. Continua opcional, com reserva em memória.                                                |
| P-02 | Segmentar os schemas só no código ou separar no banco (subdocumentos ou coleções)?        | Só no código nesta fase, sem migração.                                                         |
| P-03 | Pôr `userId` em `Task` e `Project` agora?                                                 | Sim, campo opcional com padrão `default-user`, sem login. Prepara projeções e SSE por usuário. |
| P-04 | Guardar falhas de ouvinte para reprocessar ou só registrar no log?                        | Guardar (`event_failures`) e reprocessar por comando.                                          |
| P-05 | Meta de 85%: em linhas e instruções, ou também em ramos (branches)?                       | Linhas e instruções 85%, ramos 75%.                                                            |
| P-06 | Recompensa da tarefa (`prize`/`experience`) continua gravada na tarefa ou sai só do jogo? | Sai só do jogo. O campo fica no banco como legado, sem uso.                                    |

## 10. Itens vindos da análise de código

A análise de 05/12/2026 (`PHASE7_CODE_ANALYSIS.md`) achou problemas fora dos 14 itens. Eles entram nas ondas abaixo.
Os códigos (B-01, F-01…) remetem à análise.

**Onda 0 (somar à linha de base):**

- [x] B-05: leitura única (`src/config/env.ts`), catálogo de variáveis e validação com Zod na subida, no lugar das leituras soltas de `process.env`. Agrupar por módulo (`registerAs`) passou para a Onda B
- [x] B-09: apagar o código morto (reexportação `tasks/listeners/task-events.listener.ts`, `json-sanitizer.util.ts`, `rolling-wave-db-helpers.util.ts`, barris sem uso) e mover `ai-wiki.service.spec.ts` para `tests/`
- [x] Rodar `lint` e `tsc --noEmit` nos dois lados e registrar os avisos (no Frontend falta `vue-tsc`)

**Onda A (somar):**

- [x] B-06: constante única do usuário padrão em `shared/` e decorator `@CurrentUser()` (devolve `default-user` até o login). `shared/user/`; o decorator está no Quick Add. As rotas que levam o usuário no caminho (`/character/:userId`…) ficaram como estão até o login
- [x] P-03: `userId` opcional em `Task` e `Project`, padrão `default-user`. Só documentos novos o recebem; os antigos ficam sem o campo e contam como do usuário padrão (sem migração). Os eventos de tarefa levam o dono da tarefa no envelope
- [x] B-08: desfazer o ciclo `consistency` → `hp` → `character` com um `GameProfileService`, e o ciclo dos utilitários de recorrência. O ciclo do jogo era só de tipo (`GameSettings`): bastou mover o tipo para `gamification/game-settings.types.ts`, sem serviço novo. Na recorrência, as datas foram para `recurring-dates.utils.ts`. `lint:deps`: zero ciclos

**Onda B (somar):**

- [x] B-01: esvaziar o `cpm.controller.ts` (1.377 linhas): `DependencyInferenceOrchestrator` e `DependencyCycleService`. Fazer o mesmo no `rtm.controller.ts` e no `wave-and-risk.controller.ts`. Saíram também `CriticalPathReportService`, `RTMWorkflowService` e `WaveSliceTasksService`; o CPM caiu para ~250 linhas e a RTM para 261. O de ondas caiu para 319 depois que o tratamento de erro por rota saiu
- [x] B-01: regra de lint, controller não injeta Model
- [x] B-02: cada coleção só registrada no módulo dono. Tirar `Project`, `ProjectProgress`, `ProjectWave` e `WbsNode` do `TasksModule`, e decidir se a RTM vira contexto próprio. A RTM virou o `TraceabilityModule` (`src/traceability/`); `TaskDependency` saiu do `ProjectsModule` e `PomodoroSession` passou a vir só do `PomodoroModule`. Exceção registrada no mapa: `XpEntry` e `Checkin` na importação antiga do XP
- [x] B-04: controllers chamam os serviços de caso de uso direto e a fachada `TasksService` encolhe (309 → 191 linhas; saíram os 22 métodos que só repassavam)
- [x] B-07: erros de domínio com classe própria e filtro de exceção global, sem `message.includes(...)`. Os `includes` que sobraram na IA (`wbs-ai`, `draft-generation-helpers`) decidem se vale repetir a chamada pelo texto do erro do modelo, não o status HTTP: ficam para a Onda D

**Pendências da Onda B** (ficaram de fora de propósito; as marcadas com _decidir_ dependem de escolha):

- [ ] `registerAs` nos módulos `ai`, `projects` e `shared/events`. Só `tasks` migrou: nos outros, parte das leituras
      está em funções puras e há testes que mudam `process.env` no meio, então ler na subida muda o comportamento deles
- [x] _decidido_: `checklist.service` procurava tarefas com `status: 'completed'`, que não existe (o status é `done`), e
      a busca nunca achava nada. Agora filtra `done: true`, e o teste semeia terminadas, abertas e de outro tipo
- [x] _decidido_: os 13 `try/catch` por rota do `wave-and-risk.controller` saíram e o filtro global responde. Antes todo
      erro, 404 e 400 inclusive, virava 500 "Erro ao …: …"; agora sai o status certo com a mensagem do domínio, e erro
      inesperado sai como o 500 padrão do Nest. O controller caiu para 319 linhas
- [ ] e2e `checklist` e `foundation`: agora sobem (faltava o `DomainEventsModule`), mas foram escritos contra a IA de
      verdade, que fica bloqueada em teste, e esperam mensagens antigas. Precisam de um gerador de checklist falso no módulo
      de teste. Já falhavam antes da Onda B
- [ ] `findByProjectId` e `findOne` (`TaskQueryService`) ainda lançam `BadRequestException`: trocar por
      `InvalidInputError` quando o caminho for tocado
- [ ] `XpEntry` e `Checkin` registrados também no `GamificationModule` (importação antiga do XP): some quando a
      importação for removida

**Onda C (somar, antes do SSE):** o SSE saiu antes; o cabeçalho da aba foi posto nos dois clientes até o F-01.

- [x] F-01: um cliente HTTP só (`composables/api/http.ts`, sobre o `$fetch`), o Axios saiu, e todo erro é um
      `ApiError` (`status`, mensagem do Backend, `data`) com `apiErrorMessage`. As chamadas diretas ao `$api` foram para
      `useWbsApi`. Ficam dois estilos sobre o mesmo cliente: `useApi` devolve `{ data, error }` e `useApiFetch` lança
- [ ] Fase 10 (D-03): com mais de uma instância do app, o recálculo do progresso do projeto (fila em memória em `ProjectStatsService`) pode se cruzar entre instâncias. Gravar o percentual só se as horas lidas ainda forem as do banco. As horas em si já são atômicas (`addHoursWorked`)
- [ ] F-01 (resto): ~35 componentes ainda montam o caminho na hora (`useApi('/projects/...')`); levar cada um para um
      módulo `use*Api` quando a tela for tocada
- [x] F-02: `npm run openapi:export` (Backend, modo de prévia, sem banco) grava `Backend/openapi/openapi.json`, e
      `npm run api:types` (Frontend) gera `types/api/schema.d.ts`. Os corpos dos módulos usam `ApiBody<'...Dto'>`, e
      um teste confere que toda chamada dos módulos casa com uma rota e um método do OpenAPI. Já achou um erro: o
      `moveTaskStatus` apontava para `/tasks/:id/move`, que não existe
- [ ] F-02 (resto): o Backend documenta só 9 respostas, então `Task` e `Project` do Frontend seguem escritos à mão.
      Falta criar as classes de resposta no Backend (com `@ApiOkResponse`) para gerar esses tipos também

**Onda D (somar):**

- [x] B-03: o que é regra de projeto (normalizar WBS, validar rascunho, helpers de rascunho) sai de `ai/` e volta para `projects/`. A camada de IA não importa nada do domínio. Os serviços de rascunho, WBS e ondas foram para `projects/`; o parser de JSON para `ai/guardrails/`; o texto puro comum para `shared/text/`. A regra `ai-not-to-domain` do `lint:deps` trava
- [x] Resto do B-07 na IA: a nova tentativa da monotonia (`wbs-ai`) agora olha o tipo do erro (`AiOutputInvalidError`), não o texto
- [ ] Resto do B-07 nos rascunhos: `isJsonishError` (`draft-generation-helpers`) ainda decide pelo texto do erro. Os erros vêm de vários lugares (parser, esquemas de rascunho, contagem de itens); trocar por tipo pede que a validação dos rascunhos lance `AiOutputInvalidError`. Fica para quando os rascunhos forem tocados
- [x] Rodada de fumaça com a IA de verdade: **cancelada** (06/12). O usuário não quer gastar crédito do Gemini com testes. O `id@versão` aparece no log do uso normal, e a nova tentativa é coberta pelos testes com o executor simulado

**Onda F, nova: organização do Frontend (~15h, em paralelo depois da Onda 0):**

- [x] F-03: mover os componentes de feature que estão em `components/shared` para `features/` (loot, pomodoro, planejamento, configurações, loja, herói). 16 componentes foram para `features/{loot,pomodoro,planning,settings,shop,projects,tasks}`; nenhum era do herói. Ficaram em `components/shared` os campos, `NoticeHost`, `ConfirmHost`, `ReminderHost` e `SearchPalette` (usados por várias salas)
- [x] F-04: dividir `LootLibrary.vue` (1.407 linhas) em lista, filtros e detalhe. Ficou a casca (`LootLibrary.vue`, 250 linhas, com o cofre, o cabeçalho e a lista), `LootLibraryToolbar.vue` (busca e etiquetas), `LootLibraryEmpty.vue` (baú vazio) e `LootCard.vue` (o card com os passos e as ações). "Equipar" saiu do plano: não existe na biblioteca, que só tem usar numa tarefa e apagar. O CSS foi repartido por seção; a gema e os botões, usados por vários, estão em `loot-library-shared.css`. Falta conferir na tela (QA visual)
- [x] F-04: dividir a store `task.ts` (655 linhas, 50 importadores) em leitura e ações. O estado e os getters foram para `stores/task.read.ts`, os auxiliares puros para `stores/task.helpers.ts`, e `stores/task.ts` ficou com as ações e monta o mesmo `useTaskStore`: os 50 importadores não mudaram. As ações não foram para outro arquivo porque perderiam o `this` tipado do Pinia
- [x] F-04: `max-lines` como aviso no lint (~400 por componente) e quebrar os maiores de 600 aos poucos, começando pelos que a Onda C toca (`KanbanBoard.vue`, `pages/index.vue`)
  - O Frontend não tem ESLint configurado (falta o parser de TypeScript). O aviso saiu como script: `npm run lint:size` (`scripts/check-file-sizes.mjs`) lista os arquivos acima de 400 linhas e nunca falha. Em 06/12 eram 56. Ligar o ESLint de verdade ficou em `PHASE7_PENDING_DECISIONS.md`
  - `KanbanBoard.vue`: 652 → 494 linhas. O lote visível com rolagem infinita e a medição das folhas por painel foram para `useKanbanColumns.ts`, com os próprios observadores
  - `pages/index.vue`: 709 → 478 linhas. O CSS scoped foi para `features/hall/styles/hall-page.css` (`<style scoped src>`), sem mudar uma regra
  - Os outros acima de 600 (`PomodoroWidget`, `ProjectWavesTimeline`, `WeeklyReviewDialog`, `FiltersPanel`, `RTMMatrix`…) seguem para depois, aos poucos
- [x] F-05: conferir o ciclo `WBSTreeNode.vue` ↔ `WBSTreeView.vue` (o nó deve importar a si mesmo, não o pai). O nó já se usava pelo próprio nome; o ciclo vinha do tipo `WBSNode`, que morava na árvore. O tipo foi para `sections/wbs-tree.types.ts`

Com isso a fase passa de ~145h para **~180h**. Se o tempo apertar, a Onda F e os itens de prioridade baixa (B-07,
B-08, F-05) são os primeiros a esperar.
