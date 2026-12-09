# Fase 8, fatia 6: desenho do agente orquestrador

Rascunho de 07/12/2026, na branch `feat/phase-8-agent`. As decisões de produto estão em `FASE-8-CHECKLIST.md`
(seção "Fatia 6"). Este documento diz **como** construir. Os passos marcados com ✅ na seção 6 estão prontos.

## 1. O que existe e o que falta

Já existem, como serviços separados: perguntas e SMART (`PlanningService`), WBS (`WbsAiService`), validação 8/80 e
orçamento (`WbsValidationService`), ondas (`RollingWavePlanningService`), ritmo e prazo (`PaceService`), mapa de
dependências (`dependency-map.util.ts`), riscos (`RiskService`), calibração e pesquisa (`CalibrationService`,
`MethodResearchService`) e revisão do plano (`PlanReviewService`).

Falta: (a) quem chama essas etapas na ordem e repete quando um verificador reprova; (b) um teto de chamadas de IA que
enxergue as repetições escondidas dentro dos serviços; (c) um rascunho completo guardado no servidor; (d) uma
execução que continue com a aba fechada. Não há fila de jobs no projeto (nem BullMQ), só o barramento de eventos.

## 2. Peças novas (módulo `projects/agent/`)

| Peça                             | Papel                                                                                                                                 |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `AgentRun` (schema)              | Uma execução: `projectId`, `status`, `steps[]` (estado de cada etapa), `budget` (usado e teto), `draft` (saída de cada etapa), datas. |
| `AgentStep` (interface)          | `id`, `run(ctx)` que devolve a saída, `verify(output, ctx)` que devolve violações, `advisory` (só informa).                           |
| `AgentRunService`                | Orquestrador: percorre as etapas, aplica o verificador, repete até 2 vezes com a violação no prompt, para ao estourar o teto.         |
| `CallBudget` + `AgentRunContext` | Contador de chamadas por execução, ligado ao `GeminiExecutorService` por `AsyncLocalStorage`.                                         |
| `AgentController`                | Rotas da execução (seção 5).                                                                                                          |
| Etapas (`steps/*.step.ts`)       | Um adaptador fino por etapa, que chama o serviço que já existe.                                                                       |

### 2.1 O teto que enxerga as repetições

Hoje as repetições (JSON quebrado na WBS, saída inválida em `generateValidated`, lotes de monotonia) acontecem dentro
dos serviços. Em vez de mudar cada um, o `GeminiExecutorService` consulta um `AsyncLocalStorage<AgentRunContext>`: se
houver contexto, cada chamada pedida ao executor incrementa o `CallBudget`; ao passar do teto lança
`BudgetExceededError`. As repetições de quota e sobrecarga dentro de uma chamada não contam (não geram resposta nova); uma nova pergunta por JSON inválido conta. Fora de uma execução do agente nada muda. Pesquisa forte (`searchGrounded`) conta no total de chamadas e também no teto separado de buscas.

Teto inicial: 20 chamadas e 1 pesquisa forte por execução. Atualizado em 08/12/2026: 35 chamadas e até 16 buscas por
execução, para cobrir as 15 buscas focadas do Curriculum Builder e a busca opcional da calibração. O limite de 15 buscas
do currículo também se aplica por projeto/dia; as demais pesquisas mantêm uma por dia.

### 2.2 Etapas, na ordem

| #   | Etapa                        | Serviço reaproveitado                                                                                   | Verificador (código, sem IA)                                 | Reprova?        |
| --- | ---------------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ | --------------- |
| 1   | Fontes e pesquisa (opcional) | `MaterialsService`, `MethodResearchService`                                                             | há texto utilizável                                          | não             |
| 2   | SMART                        | `PlanningService.generateSmartObjective`                                                                | tem `weeklyHours` > 0 e prazo                                | sim             |
| 3   | WBS                          | `WbsAiService.generateWbs`                                                                              | regra 8/80 e cobertura do orçamento (`WbsValidationService`) | sim             |
| 4   | Ondas                        | `RollingWavePlanningService`                                                                            | cabe no prazo                                                | sim             |
| 5   | Ritmo e prazo                | `PaceService.getOverview`                                                                               | previsão dentro do prazo                                     | sim             |
| 6   | Dependências                 | `dependency-map.util.ts`                                                                                | sem ciclo (código novo se não existir)                       | sim             |
| 7   | Riscos                       | `RiskService.proposeRisks` (extraído de `assessRisks`, sem gravar)                                      | nenhum; os riscos altos viram notas                          | não, só informa |
| 8   | Calibração                   | `CalibrationService.calibrate` com `plannedHours` do rascunho; só roda se o usuário pediu (`calibrate`) | nenhum; a nota diz onde o plano cai na faixa real            | não, só informa |

Repetição: no máximo 2 (3 execuções por etapa). O modelo recebe a violação como instrução (`feedback` novo e opcional
nos construtores de prompt de WBS e SMART). Depois da última tentativa, a etapa fica `needs_attention` e a execução
para ali, com a violação visível.

### 2.3 Jornada e equilíbrio (08/12/2026)

Ficaram de fora do desenho original e foram acrescentadas depois do primeiro uso real. Moram em
`traceability/agent/` e se registram na cadeia ao iniciar (`insertAgentStep`), porque a rastreabilidade depende de
projetos e não o contrário.

- **Jornada** (`journey`, depois da WBS): a IA indica o item de cada pacote do rascunho (mesmo prompt do botão
  "Vincular pacotes", em lotes de 30). Só informa, nunca cria pacotes; é pulada sem itens de jornada. Na aprovação,
  depois de salvar a WBS, o caminho do pacote vira o id real.
- **Equilíbrio** (`balance`, depois das ondas): sem IA; aponta hábitos que começam tarde e longos intervalos sem
  trabalho na prévia das ondas.

## 3. Ponto de atenção: nada pode ser gravado antes da aprovação

O agente só devolve rascunho. A WBS já nasce assim (`generate-wbs` não grava). As ondas hoje são geradas a partir da
WBS **salva**, então a etapa 4 precisa de uma versão sem escrita. O spike mostrou que a parte pura existe (seção 3.1).

Na aprovação, a escrita segue a ordem que o usuário já conhece: SMART, `save-wbs`, `generate-waves`, e só então as
sugestões de risco e calibração viram o que o usuário marcou. Sem transação multi-documento garantida, cada escrita é
idempotente e o `AgentRun` guarda até onde chegou, para retomar se algo falhar no meio.

### 3.1 Resultado do spike (08/12/2026)

- **Ondas**: `createInitialWaves` mistura leitura e escrita (apaga ondas, ajusta o prazo do projeto, grava ondas e chama a
  IA dos objetivos das fatias), mas o miolo já é puro: `sliceWbsPackagesIntoWaves`, `scheduleWaves` e
  `describeWaveFromSlices` são funções de `utils/`. Falta só extrair `buildSlicingPackages` (privado, mas sem efeito
  colateral) para um util e criar `previewWaves(wbsTree, project, hoje)`. Os nós do rascunho não têm `_id`; a prévia
  usa ids sintéticos. Na prévia os objetivos das fatias ficam provisórios ("Parte n/m"): a IA que os reescreve só roda na
  aprovação, o que **economiza uma chamada por grupo de 12 pacotes** no orçamento do agente.
- **Ritmo e prazo**: `PaceService` lê o banco (projeto, nós, progresso, tarefas) e só faz sentido com projeto em
  andamento. No rascunho o verificador usa as funções puras: `assessFeasibility` e o `adjustedDeadline` de
  `scheduleWaves`. O `PaceService` fica para o observador depois da aprovação.
- **Dependências**: elas ligam **tarefas**, e as tarefas só existem depois que as fatias são detalhadas, não na hora de
  gerar o plano. Não há nada a checar no rascunho. A detecção de ciclo já existe: `buildDependencyMap` conta
  `cycleEdges` e ignora as arestas em ciclo (e há `dependency-cycle.service.ts` em `tasks/`). Nenhum código novo de
  ciclo. A etapa sai da cadeia do rascunho e vira verificação do observador (passo 10), sobre as tarefas da onda
  detalhada.

## 4. Execução assíncrona sem fila

Roda no processo, em segundo plano, com o estado persistido no `AgentRun` depois de cada etapa. Se o servidor
reiniciar, no boot as execuções em `running` viram `interrupted` (o usuário vê o que foi feito e pode continuar). Uma
execução ativa por projeto (índice único parcial). Quando o volume pedir, trocar por fila sem mudar as rotas.

## 5. API

| Rota                                  | O que faz                                                                                                      |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `POST /projects/:id/agent/runs`       | Cria a execução (corpo: respostas do SMART já confirmadas). Devolve `runId`.                                   |
| `GET /projects/:id/agent/runs/open`   | A execução em aberto do projeto (rodando, parada ou esperando aprovação), ou `null`; a tela a retoma ao abrir. |
| `GET /projects/:id/agent/runs/:runId` | Estado, progresso por etapa, orçamento e rascunho. O frontend consulta a cada 2 s.                             |
| `POST .../continue`                   | Retoma uma execução parada por teto ou etapa em `needs_attention`, com novo orçamento.                         |
| `POST .../approve`                    | Corpo: seções aprovadas. Grava na ordem da seção 3.                                                            |
| `POST .../discard`                    | Descarta o rascunho.                                                                                           |

Tipos pelo OpenAPI, como no resto do projeto (regerar `schema.d.ts`). Registrar qualquer prompt novo em
`prompt-catalog.ts` com `budget`.

## 6. Ordem de construção (cada passo com testes e commit próprios)

0. ~~Spike~~ (feito, ver seção 3.1): `previewWaves` é uma extração pequena; dependências saem do rascunho.
1. ✅ `CallBudget` + `AgentRunContext` no `GeminiExecutorService`, com testes (sem contexto, no teto, repetição conta).
2. ✅ `AgentRun` (schema) + `AgentRunService` com etapas **falsas**: repetição, parada por teto, `needs_attention`,
   reinício do servidor. Testes sem Gemini nem Atlas.
3. ✅ Etapas reais SMART e WBS com `feedback` nos prompts e verificadores.
4. ✅ Etapas de ondas (com `previewWaves` extraído) e de ritmo e prazo.
5. ✅ Etapas de riscos e calibração (só informam).
6. ✅ Rotas, DTOs, OpenAPI e `approve` com gravação idempotente.
7. ✅ Frontend: painel da execução (progresso por etapa, orçamento, parada), tela de revisão completa com uma seção por
   etapa (reaproveita `WbsDraftReview`) e o botão "Aprovar plano".
8. ✅ Aba "Fontes" no livro: fontes enviadas, fontes extras sugeridas da web com citação, perguntas ao material.
   Depois do uso real, as perguntas viraram o capítulo "Conversa", sobre o projeto inteiro.
9. ✅ Perguntas dirigidas do SMART: o agente devolve só o que falta, com resposta sugerida e fonte; as respostas
   confirmadas iniciam a execução.
10. ✅ Observador depois da aprovação: dentro da revisão semanal, reavalia risco, ritmo (`PaceService`) e ciclos de
    dependência (`cycleEdges`) e propõe, sem escrever.

Passos 1 a 6 são backend puro e testável sem tela. O passo 7 é o primeiro que o usuário vê; vale testá-lo à mão antes
de seguir para 8 a 10.

## 7. Riscos e como tratar

- **Crédito**: teto por execução, pesquisa forte limitada a 1, cache de 30 dias reaproveitado; testes sempre mockados.
- **Verificador reprova sem parar**: máximo 2 repetições e a execução para; o usuário decide.
- **Gravação pela metade na aprovação**: escritas idempotentes e progresso guardado no `AgentRun`.
- **Texto de fonte e de web como instrução**: segue delimitado como dado (já é regra do projeto).
- **Execução órfã após reinício**: marcada `interrupted` no boot.
- **Duas execuções ao mesmo tempo**: bloqueado por projeto.

## 8. Fora do escopo desta fatia

Embeddings e tutor do projeto (itens 4 e 5 do REQUISITOS), Starter Pack e a pesquisa autônoma de trilha de
especialistas (itens 1 e 2). O agente da fatia 6 prepara o terreno, mas não os entrega.
