# Fase 12: checklist de implementação

Arquitetura Cognitiva e Psicologia Comportamental. Requisitos completos em `REQUISITOS.md` (seção Fase 12, linhas 959–1020, 28 itens). Marque `[x]` ao concluir.

> **Regras gerais:** zero chamada real ao Gemini ou ao Atlas nos testes automatizados, commits convencionais com assunto em minúsculas, `git add` com caminhos explícitos e nunca iniciar servidor com `.env` de produção nos testes.

Plano fechado em `14/12/2026`, por entrevista `/grill-me` (`Q1` a `Q6`), sobre a base `main` (`df39cbc7`) na branch `feat/phase-12`. Nenhuma decisão em aberto.

## Portão de Qualidade Obrigatório por Fatia (Lições das Fases 10 e 11)

Ao término de **cada** fatia, todos os 6 critérios abaixo são bloqueantes antes de pedir o `"ok"` do usuário:

1. **Boot real de DI do NestJS:** teste automatizado compilando `AppModule` completo (`Test.createTestingModule({ imports: [AppModule] }).compile()`) para garantir que todo provider injetado entre módulos está devidamente em `exports`.
2. **Teste de integração ponta a ponta da fatia (`MongoMemoryServer`):** exercitar controller, service, listener e repositório reais juntos, cobrindo segurança contra concorrência (upserts atômicos com índice único em vez de `findOne` + `create`) e respeito ao fuso do usuário (`tzOffsetMinutes`).
3. **Zero regressão nas suítes existentes:** rodar a suíte **completa** do Backend (`npm.cmd test`) e a suíte **completa** do Frontend (`npx.cmd vitest run`). Nenhum componente novo montado globalmente ou em fichas existentes pode disparar `$fetch` sem `try/catch` nem poluir mocks de `http.post` de testes legados.
4. **Qualidade estática completa:**
   - Backend: `npx.cmd tsc --noEmit -p tsconfig.json`, `npm.cmd run lint`, `npm.cmd run lint:deps` (0 erros no `dependency-cruiser`) e `npm.cmd run build`.
   - Frontend: `npm.cmd run typecheck` (`vue-tsc --noEmit`), `npm.cmd run lint` e `npm.cmd run lint:size` (componentes novos abaixo de 300 linhas).
5. **Guardrails de IA e configurações:** todo prompt novo no `PromptRegistry` com schema Zod estrito, `maxOutputTokens >= 1024`, teto diário configurável e fallback determinístico local; nenhum valor padrão de formulário pode sobrescrever configurações personalizadas do usuário sem intenção explícita.
6. **Roteiro curto de verificação manual:** entregar passo a passo objetivo (UI + endpoints) e **pausar** aguardando o `"ok"` do usuário antes de iniciar a fatia seguinte.

## Decisões

- [x] **Estrutura e processo (Q1):** 4 fatias entregáveis cobrindo todos os **28 itens** de `REQUISITOS.md`, executadas na branch `feat/phase-12` (`df39cbc7`), com Portão de Qualidade completo e pausa para validação manual a cada fatia.
- [x] **Carga Cognitiva, Chunking e Efeito Zeigarnik (Q2 — itens 1, 2, 4, 5, 10, 11):**
  - Limite visual configurável na tela (padrão `7` itens visíveis por coluna/lista, faixa `5..9`, com botão _"Ver mais N"_ e destaque de **"Próximo Passo"** no topo).
  - _Chunking_ automático e progressivo em projetos com `> 7` tarefas: agrupa por onda/pacote WBS colapsável (_disclosure progressivo_) mantendo foco no bloco ativo.
  - Tarefas Ativas (`doing` / iniciadas / interrompidas) ficam em evidência até resolução; bloco **"Em Aberto / Zeigarnik"** no Mural (`/tasks`) e no Gabinete do Dia (`/day`) destaca pendências interrompidas ou com `postponeCount >= 1` e oferece fechamento/retomada em 1 clique.
  - Redução de atenção dividida e fricção: ações principais de foco/conclusão/checklist reunidas no mesmo painel da tarefa sem exigir troca de sala.
- [x] **Modo Execução Unificado, Sessões Guiadas e Critério Observável (Q3 — itens 3, 17, 18, 27):**
  - Evolui `useFocusMode` + `PomodoroSession` em um único **Modo Execução** minimalista em 3 passos: (1) escolher **1 tarefa** por vez → (2) confirmar intenção + **critério observável de concluído** (`successCriteria`) → (3) timer limpo só com tarefa, critério, checklist e captura de pensamentos intrusivos → (4) debrief de conclusão/impedimento.
  - Para tarefas classificadas como **Quest profunda** (`kind === 'quest'` com `difficulty >= deepMissionMinDifficulty` ou `pomodorosPlanned >= deepMissionMinPomodoros`), o campo curto `successCriteria` é obrigatório antes de iniciar um **Bloco Maker**.
- [x] **Ferramentas de Foco, Pausa Limpa e Deep Work (Q4 — itens 19, 20, 21, 22, 23):**
  - **Foco visual pré-sessão (30–60s):** exercício opcional (sempre com botão _"Pular"_) com ponto focal pulsante antes de iniciar foco/Maker.
  - **Pensamentos intrusivos in-session (item 20):** campo rápido integrado à **Caixa de Descarga** (item 26) e ao `debrief.intrusions` da `PomodoroSession`.
  - **Placar de Deep Work (item 21):** soma minutos concluídos de `focus` + `maker` no dia (`tzOffsetMinutes`), exibe barra `X / 4h` e alerta gentil ao atingir `240 min/dia`.
  - **Pausa Limpa / Redes Sociais (items 22, 23):** durante intervalos (`short-break` / `long-break`), ativa modo _Pausa Limpa_ com lista editável de domínios/apps a evitar, aviso gentil se o Sentinel (Fase 11) detectar rede social nessa lista (gancho pronto para bloqueio real do Guardião do OS na Fase 13) e card de **expansão do campo visual** (20–30s olhando ponto distante).
- [x] **Flow, Detecção Ansiosas/Entediantes e Relatório de Viés (Q5 — itens 15, 16, 28):**
  - Detecção determinística local: **ansiosas** (`difficulty >= 4` ou `pomodorosPlanned >= 4` ou `postponeCount >= 2` → sugerir decomposição em sub-passos ou sprint de 5 min) e **entediantes** (`difficulty <= 1` ou duração `<= 15 min` ou `upkeep` repetitivo → sugerir agrupamento em _Batch_ ou micro-recompensa).
  - **Relatório de Viés Pessoal:** calculado deterministicamente no Backend comparando estimado (`pomodorosPlanned * pomodoroFocusMin`) vs real (`actualSeconds` concluídos) por `themeTag`/`contextTag` (amostra mínima `>= 3` tarefas concluídas), sugerindo multiplicador aplicável em 1 clique (ex.: `escrita ×1.4`) ao estimar novas tarefas.
- [x] **Arquitetura de UI sem 8ª sala, Autonomia, Recomeço, WOOP e Brain Dump (Q6 — itens 6–9, 12–14, 24–26):**
  - Preserva as 7 salas atuais de `GUILD_ROOMS`.
  - **Caixa de Descarga (item 26):** botão/modal discreto sempre acessível junto à `SentinelPill.vue` (e atalho global) para capturar pensamentos e converter em 1 clique em **Tarefa**, **Nota/Crônica** ou **Parking Lot** (arquivado fora do foco ativo).
  - **Marcos de Recomeço (item 24) & Diário/Valor Armazenado (item 13):** vivem no **Gabinete do Dia (`/day`)**, com detecção automática de segunda-feira / 1º do mês / pós-feriado + acionamento manual, permitindo arquivar backlog antigo, escolher 1–3 focos e reiniciar streaks/loops sem punição (`gentleMode`). O Diário visual combina `chronicles` (Fase 10) + vitórias + aprendizados.
  - **Template WOOP assistido por Gemini (item 25):** na ficha do Projeto/Tarefa, gera e edita _Desejo → Resultado → Obstáculo → Plano Se-Então_ (`PromptRegistry` + Zod + fallback local), com opção de salvar o _"Plano Se-Então"_ direto em `if_then_rules` (Fase 11).
  - **Autonomia e Padrões Aprendidos (itens 6–9, 12, 14):** personalização de módulos visíveis, visualização padrão, micro-celebração opcional ao concluir, recompensa variável ligada ao `VARIABLE_REWARD_TIERS` da Fase 6, recomendações sempre adiáveis/dispensáveis e painel transparente dos padrões aprendidos (multiplicadores, horários de pico, duração preferida) editável/resetável em `SettingsDialog.vue`.

## Mapa de Cobertura (28/28 itens de `REQUISITOS.md`)

| Fatia       | Itens cobertos                    | Tema                                                                                                                                                         |
| ----------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Fatia 1** | 1, 2, 4, 5, 8, 9, 10, 11          | Carga Cognitiva (7±2, Chunking, Atenção Dividida, Fricção), Autonomia/Controle e Tarefas Ativas / Zeigarnik                                                  |
| **Fatia 2** | 3, 17, 18, 19, 20, 21, 22, 23, 27 | Modo Execução Guiado, Critério Observável (`successCriteria`), Foco Visual, Intrusões, Placar Deep Work 4h, Pausa Limpa & Visão Panorâmica                   |
| **Fatia 3** | 6, 7, 12, 13, 14, 15, 16, 28      | Micro-celebração, Progresso Significativo, Recompensa Variável, Diário/Valor Armazenado, Padrões Aprendidos, Flow (Ansiosas/Entediantes) & Relatório de Viés |
| **Fatia 4** | 24, 25, 26                        | Marcos de Recomeço ("Fresh Start"), Template WOOP (Gemini + Zod + Se-Então) e Caixa de Descarga (Brain Dump)                                                 |

---

## Fatia 1: Carga Cognitiva, Autonomia e Efeito Zeigarnik (itens 1, 2, 4, 5, 8, 9, 10, 11)

### Backend

- [x] **Configurações cognitivas e de autonomia** (`settings.defaults.ts`, `settings.schema.ts`, `update-settings.dto.ts`):
  - `cognitiveVisibleLimit` (`5..9`, padrão `7`), `chunkingThreshold` (`5..20`, padrão `7`), `enabledModules` (flags para módulos opcionais: `woop`, `brainDump`, `deepWorkScore`, `variableRewards`, `freshStart`), `defaultTasksView` (`'mural' | 'day' | 'list'`), `microCelebrationEnabled` (padrão `true`), `dismissedSuggestions` / cooldown respeitado para recomendações não-intrusivas (item 9).
- [x] **Endpoint/serviço de pendências Zeigarnik e Próximo Passo** (`Backend/src/tasks/services/cognitive/`):
  - `ZeigarnikService`: lista tarefas iniciadas/em andamento (`doing`), interrompidas em sessão Pomodoro/Maker ou com `postponeCount >= 1`, ordenadas por urgência de fechamento + cálculo determinístico do `"Próximo Passo"` recomendado.
  - `GET /tasks/:userId/zeigarnik` e `POST /tasks/:userId/suggestions/:key/dismiss` (adiar/ignorar qualquer recomendação sem punição).

### Frontend

- [x] **Limite 7±2 e Próximo Passo no Mural (`/tasks`) e Gabinete do Dia (`/day`):**
  - Limitar colunas/listas a `cognitiveVisibleLimit` (padrão `7`) com botão `"Ver mais N"` e card de destaque **"Próximo Passo"** no topo.
  - Bloco discreto **"Em Aberto (Zeigarnik)"** destacando tarefas iniciadas/interrompidas com ações diretas (_Retomar_, _Concluir_, _Adiar 1h_).
- [x] **Chunking progressivo em projetos grandes (`> 7` tarefas):**
  - Agrupar tarefas por onda/pacote WBS em seções colapsáveis (mantendo aberto apenas o bloco atual/próximo).
- [x] **Redução de atenção dividida, consistência de ações e autonomia (itens 4, 5, 8, 9):**
  - Padronizar barra de ações principais (Iniciar Foco, Concluir, Checklist) sempre na mesma posição nos cartões/fichas.
  - Nova seção **Arquitetura Cognitiva & Fluxo** em `SettingsDialog.vue` para personalizar módulos habilitados, limite `7±2` e visualização padrão.

### Testes & Verificação da Fatia 1

- [x] Jest: unitário de `ZeigarnikService` + validação de `cognitiveVisibleLimit` / `enabledModules` em `settings.service.spec.ts`; integração `cognitive-slice1.integration.spec.ts` com `MongoMemoryServer`; boot real de `AppModule`; suíte completa, `tsc`, `lint`, `lint:deps` e `build`.
- [x] Vitest: testes de chunking progressivo, limite `7±2` com _"Ver mais"_, bloco Zeigarnik e `SettingsDialog`; suíte completa, `vue-tsc`, `lint` e `lint:size`.
- [x] Verificação manual da Fatia 1 entregue e aprovada pelo usuário.

---

## Fatia 2: Modo Execução Guiado, Critério Observável e Ferramentas de Foco (itens 3, 17, 18, 19, 20, 21, 22, 23, 27)

### Backend

- [x] **Critério observável de concluído** (`task.schema.ts`, `create-task.dto.ts`, `update-task.dto.ts`):
  - Adicionar `successCriteria?: string` (curto, até `200` chars) em `Task`.
  - Em `PomodoroService.startSession`: se `kind === 'maker'` e a tarefa for **Quest profunda** (`kind === 'quest'` com `difficulty >= deepMissionMinDifficulty` ou `pomodorosPlanned >= deepMissionMinPomodoros`) e não possuir `successCriteria` (nem no body do start nem salvo na tarefa), rejeitar com `400 Bad Request` claro exigindo o critério observável (item 27).
- [x] **Placar de Deep Work (`4h/dia`) e Pausa Limpa** (`pomodoro.service.ts`, `pomodoro.controller.ts`, `settings`):
  - Endpoint `GET /pomodoro/:userId/deep-work-today` (usando `tzOffsetMinutes`): retorna `minutesToday`, `targetMinutes: 240`, `reachedFourHours: boolean` e lista de sessões concluídas hoje.
  - Configuração `breakBlockedDomains: string[]` (padrão editável, ex.: `['instagram.com', 'tiktok.com', 'x.com', 'reddit.com', 'youtube.com']`) usada no modo _Pausa Limpa_ (e integrada aos sinais do Sentinel da Fase 11).

### Frontend

- [x] **Modo Execução Guiado (`ExecutionModeOverlay.vue` + `useFocusMode.ts` + `usePomodoro.ts`):**
  - Fluxo em 3 passos: (1) selecionar **1 tarefa** → (2) confirmar `intention` + `successCriteria` (obrigatório em Quest profunda antes de Bloco Maker) + opção de **Foco Visual Pré-Sessão (30–60s)** com botão _"Pular"_ → (3) tela limpa de execução mostrando apenas tarefa, `successCriteria`, checklist interativa, timer e campo rápido de **Pensamentos Intrusivos** (salvo na Caixa de Descarga / `debrief.intrusions`) → (4) debrief final (conclusão ou impedimento).
- [x] **Placar de Deep Work (4h) & Pausa Limpa + Visão Panorâmica:**
  - Widget/barra `DeepWorkScoreBadge.vue` exibindo `X / 4h` com alerta gentil não-bloqueante ao cruzar `240 min`.
  - Tela de intervalo (`short-break` / `long-break`) exibindo card de **Expansão do Campo Visual** (timer suave de 20–30s) e aviso de **Pausa Limpa** (lista de redes a evitar + alerta gentil se o Sentinel captar domínio bloqueado).

### Testes & Verificação da Fatia 2

- [x] Jest: bloqueio `400` ao iniciar Bloco Maker em Quest profunda sem `successCriteria` + permissão após informar `successCriteria`; cálculo de `deep-work-today` respeitando `tzOffsetMinutes` e marco `>= 240 min`; integração `focus-slice2.integration.spec.ts` com `MongoMemoryServer`; boot real de `AppModule`; suíte completa, `tsc`, `lint`, `lint:deps` e `build`.
- [x] Vitest: fluxo completo do `ExecutionModeOverlay.vue` (foco visual 30–60s pulável, captura de intrusão, critério observável, placar 4h e pausa panorâmica); suíte completa, `vue-tsc`, `lint` e `lint:size`.
- [x] Verificação manual da Fatia 2 entregue e aprovada pelo usuário.

---

## Fatia 3: Motivação Sustentável, Flow e Relatório de Viés (itens 6, 7, 12, 13, 14, 15, 16, 28)

### Backend

- [x] **Classificação de Flow determinística e Relatório de Viés** (`Backend/src/tasks/services/cognitive/`):
  - `FlowAdvisorService`: classifica tarefas abertas em `anxious` (`difficulty >= 4` ou `pomodorosPlanned >= 4` ou `postponeCount >= 2`) ou `bored` (`difficulty <= 1` ou duração estimada `<= 15 min` ou `upkeep` repetitivo) e retorna sugestão acionável (_Decompor / Sprint 5 min_ ou _Agrupar em Batch / Micro-recompensa_).
  - `EstimationBiasService`: agrega tarefas concluídas com tempo real registrado (`PomodoroSession` vinculada) agrupadas por `themeTag` / `contextTag` (mínimo `>= 3` amostras por categoria), calcula razão `actual / estimated` e sugere multiplicador (ex.: `×1.4`) com endpoint para aplicar/salvar como preferência aprendida.
  - Endpoints: `GET /tasks/:userId/flow-hints`, `GET /tasks/:userId/estimation-bias`, `POST /tasks/:userId/learned-preferences/apply` e `DELETE /tasks/:userId/learned-preferences`.
- [x] **Padrões Aprendidos & Valor Armazenado (itens 13 e 14):**
  - Persistência transparente de preferências aprendidas (`learnedPreferences`: multiplicadores por tag, horário de pico, duração preferida de foco), sempre visíveis e resetáveis pelo usuário.
  - Endpoint agregador do **Diário / Valor Armazenado** (`GET /chronicles/:userId/timeline`) combinando vitórias concluídas, crônicas e aprendizados recentes.

### Frontend

- [x] **Micro-celebração e Recompensa Variável (itens 6 e 12):**
  - Feedback positivo imediato ao concluir tarefa (micro-celebração visual/sonora opcional respeitando `microCelebrationEnabled` e `soundEnabled`) exibindo também eventual bônus do `VARIABLE_REWARD_TIERS` (Fase 6), com toggle rápido para desativar.
- [x] **Progresso Significativo & Diário / Valor Armazenado (itens 7 e 13):**
  - Painel no Gabinete do Dia (`/day`) com consistência semanal, tarefas finalizadas, projetos avançando e linha do tempo visual de vitórias/aprendizados.
- [x] **Cartões de Flow (Ansiosas/Entediantes), Relatório de Viés e Transparência de Padrões (itens 14, 15, 16, 28):**
  - Selo/sugestão discreta em tarefas ansiosas (_Decompor_) e entediantes (_Agrupar Batch_).
  - Card **Relatório de Viés & Padrões Aprendidos** (no Gabinete do Dia e em `SettingsDialog.vue`) com botão de aplicar multiplicador em 1 clique ao criar/estimar tarefas e botão de resetar padrões aprendidos.

### Testes & Verificação da Fatia 3

- [x] Jest: unitário de `FlowAdvisorService` e `EstimationBiasService` (amostra mínima `>= 3`, multiplicadores por tag, reset de preferências); integração `bias-flow-slice3.integration.spec.ts` com `MongoMemoryServer`; boot real de `AppModule`; suíte completa, `tsc`, `lint`, `lint:deps` e `build`.
- [x] Vitest: micro-celebração opcional, cards de Flow, Diário/Valor Armazenado e Relatório de Viés; suíte completa, `vue-tsc`, `lint` e `lint:size`.
- [x] Verificação manual da Fatia 3 entregue e aprovada pelo usuário.

---

## Fatia 4: Marcos de Recomeço, Template WOOP (LLM) e Caixa de Descarga (itens 24, 25, 26)

### Backend

- [x] **Caixa de Descarga (`BrainDumpItem`)** (`Backend/src/cognitive/schemas/brain-dump-item.schema.ts`, `BrainDumpService`, `BrainDumpController`):
  - CRUD + conversão atômica em 1 clique (`POST /cognitive/:userId/brain-dump/:id/convert`) para `task` (cria tarefa real), `note` (registra nota/crônica) ou `parking-lot` (arquiva fora do foco ativo), mantendo rastreabilidade `convertedToType` / `convertedToId`.
- [x] **Template WOOP com Gemini (`PromptRegistry` + Zod + fallback local)** (`Backend/src/ai/prompts/cognitive/woop.prompts.ts`, `WoopService`):
  - Novo tipo em `prompt-inputs.types.ts` (sem importar domínio), builder puro e registro `'cognitive.woop'` em `prompt-catalog.ts` com schema Zod estrito (`wish`, `outcome`, `obstacle`, `planIf`, `planThen`) e `maxOutputTokens: 1024` + fallback determinístico local.
  - Schema `WoopPlan` linkado a `projectId` e/ou `taskId`, com endpoint `POST /cognitive/:userId/woop/:id/create-rule` para materializar o _"Plano Se-Então"_ direto em `if_then_rules` (Fase 11).
- [x] **Marcos de Recomeço ("Fresh Start")** (`FreshStartService`):
  - Detecta automaticamente marcos (segunda-feira, 1º do mês, pós-feriado ou acionamento manual respeitando `tzOffsetMinutes`), permite arquivar backlog antigo selecionado (`status: 'archived'` / fora do backlog ativo), definir `1..3` focos principais e reiniciar loops gentis/streaks sem punição.

### Frontend

- [x] **Caixa de Descarga Global (`BrainDumpDrawer.vue`):**
  - Botão discreto sempre acessível junto à `SentinelPill.vue` (e atalho de teclado), captura rápida em 1 linha e botões de conversão em 1 clique (_Virar Tarefa_, _Nota_, _Parking Lot_).
- [x] **Template WOOP (`WoopCard.vue`):**
  - Integrado na ficha de Projeto e de Tarefa, com botão _"Gerar com IA"_, edição livre dos 4 blocos (_Desejo → Resultado → Obstáculo → Plano Se-Então_) e botão _"Salvar como Regra Se-Então"_ (Fase 11).
- [x] **Modal/Ritual de Marco de Recomeço (`FreshStartModal.vue`):**
  - Exibido no Gabinete do Dia (`/day`) quando há marco detectado (sempre adiável/dispensável) ou acionado manualmente: revisão de backlog antigo para arquivar, escolha de 1–3 focos e reinício gentil.

### Testes & Verificação da Fatia 4

- [x] Jest: unitário de `WoopService` (schema Zod + fallback sem chamar Gemini real), `BrainDumpService` (conversões para tarefa/nota/parking-lot) e `FreshStartService` (detecção segunda/dia 1º/manual + arquivamento sem punição); integração `cognitive-slice4.integration.spec.ts` com `MongoMemoryServer`; boot real de `AppModule`; suíte completa, `tsc`, `lint`, `lint:deps` e `build`.
- [x] Vitest: `BrainDumpDrawer.vue`, `WoopCard.vue`, `FreshStartModal.vue`; suíte completa, `vue-tsc`, `lint` e `lint:size`.
- [x] Atualizar matriz de progresso em `Project/REQUISITOS.md` (Fase 12 -> `28/28`) após aprovação manual final da Fatia 4.
