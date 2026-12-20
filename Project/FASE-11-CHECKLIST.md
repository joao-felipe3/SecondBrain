# Fase 11: checklist de implementação

Monitoramento e Interpretação Assistida (IA). Requisitos completos em `REQUISITOS.md` (seção Fase 11, linhas 918–956, 10 itens). Marque `[x]` ao concluir.

> **Nota de escopo:** os requisitos de Periodização da Produtividade / Readiness / DAPRE / CTL-ATL-TSB pertencem à Fase 15 em `REQUISITOS.md` (bloco "Periodização e carga"; readiness foi para a Fase 17) e ficam fora desta fase.
>
> **Regras gerais:** zero chamada real ao Gemini ou ao Atlas nos testes automatizados, commits convencionais com assunto em minúsculas, `git add` com caminhos explícitos e nunca iniciar servidor com `.env` de produção nos testes.

Plano fechado em `12/12/2026`, por entrevista `/grill-me` (`Q1` a `Q9`), sobre a base `fix/phase-10-wiring` (`b05263f5`) na worktree `SecondBrain-fase9-s45` (branch `feat/phase-11-monitoring`). Nenhuma decisão em aberto.

## Portão de Qualidade Obrigatório por Fatia (Lições da Fase 10)

Ao término de **cada** fatia, todos os 6 critérios abaixo são bloqueantes antes de pedir o `"ok"` do usuário:

1. **Boot real de DI do NestJS:** teste automatizado compilando `AppModule` completo (`Test.createTestingModule({ imports: [AppModule] }).compile()`) para garantir que todo provider injetado entre módulos está devidamente em `exports` (evita a regressão de boot vista em `3a8a6bb5`).
2. **Teste de integração ponta a ponta da fatia (`MongoMemoryServer`):** exercitar controller, service, listener e repositório reais juntos, cobrindo segurança contra concorrência (upserts atômicos com índice único em vez de `findOne` + `create`) e respeito ao fuso do usuário (`tzOffsetMinutes`).
3. **Zero regressão nas suítes existentes:** rodar a suíte **completa** do Backend (`npm.cmd test`) e a suíte **completa** do Frontend (`npx.cmd vitest run`). Nenhum componente novo montado globalmente ou em fichas existentes pode disparar `$fetch` sem `try/catch` nem poluir mocks de `http.post` de testes legados.
4. **Qualidade estática completa:**
   - Backend: `npx.cmd tsc --noEmit -p tsconfig.json`, `npm.cmd run lint`, `npm.cmd run lint:deps` (0 erros no `dependency-cruiser`) e `npm.cmd run build`.
   - Frontend: `npm.cmd run typecheck` (`vue-tsc --noEmit`), `npm.cmd run lint` e `npm.cmd run lint:size` (componentes novos abaixo de 300 linhas).
5. **Guardrails de IA e configurações:** todo prompt novo no `PromptRegistry` com schema Zod estrito, `maxOutputTokens >= 1024` (evitando truncamento de JSON em modelos com raciocínio), teto diário configurável (`monitoringAiMaxPerDay`) e fallback determinístico local; nenhum valor padrão de formulário pode sobrescrever configurações personalizadas do usuário sem intenção explícita.
6. **Roteiro curto de verificação manual:** entregar passo a passo objetivo (UI + endpoints) e **pausar** aguardando o `"ok"` do usuário antes de iniciar a fatia seguinte.

## Decisões

- [x] **Base e processo (Q1, Q2):** branch `feat/phase-11-monitoring` criada a partir de `fix/phase-10-wiring` na worktree `SecondBrain-fase9-s45`; portão completo + pausa com roteiro manual a cada fatia.
- [x] **Coleta em 3 fontes sem depender do desktop/OS (Q3 — itens 1 e 3):** opt-in (`monitoringEnabled`, padrão `false`) e pausável em 1 clique (`monitoringPaused`). Combina:
  1. Prompt discreto no intervalo configurado (`monitoringIntervalMinutes`, padrão `30`, faixa `5..240`) perguntando _"Em que você está agora?"_ (respeitando Quiet Hours / sono da Rotina).
  2. Sinais internos automáticos do SecondBrain (início/fim/interrupção de foco, inatividade prolongada, adiamentos de tarefa).
  3. Endpoint REST pronto (`POST /monitoring/:userId/signals` com `source: 'manual' | 'app' | 'os-guardian'`) para receber o futuro Guardião do OS da Fase 13.
- [x] **Privacidade, Allowlist/Denylist em 2 controles e sanitização obrigatória (Q4 — itens 2 e 3):** cada regra por padrão/domínio/app define dois controles explícitos: `"Gravar?"` (`recordSignal: boolean` — se `false`, Denylist descarta antes mesmo de persistir no Mongo) e `"Enviar à IA?"` (`allowAi: boolean` — se `false`, mantém apenas local, podendo fixar rótulo `productive | neutral | distracted`). Todo texto passa antes por sanitizador determinístico puro (`sanitizeContextSignal`): remove URLs completas/query strings/fragmentos, e-mails, tokens/chaves (`Bearer`, `sk-`, hashes longos), CPFs/sequências numéricas sensíveis, caminhos locais de arquivo (`C:\Users\...`, `/home/...`, `/Users/...`), colapsa espaços e trunca em `140` caracteres.
- [x] **Classificação híbrida + aprendizado duplo pelo feedback (Q5 — itens 4, 5 e 6):** categorias `productive | neutral | distracted` (alinhadas ao check-in da Fase 6), com `confidence` (`0..1`) e `rationale` curto (_"por que foi distração?"_). Ordem de avaliação: 1º regras locais/privacidade do usuário (custo zero de IA) → 2º Gemini via `PromptRegistry` (`monitoring.classify-signal` + Zod + `maxOutputTokens: 1024`) injetando missão ativa/projeto e até 6 correções recentes/similares do usuário como _few-shot_ compacto (respeitando `monitoringAiMaxPerDay`, padrão `20`) → 3º fallback heurístico determinístico local. Ao corrigir uma classificação, o usuário atualiza o sinal (`classificationSource: 'user-corrected'`) e pode criar/atualizar em 1 clique uma regra local para aquele padrão.
- [x] **Intervenções leves "Sem Capataz" e sprint de 5 min (Q6 — itens 7 e 8):** após `distractionStreakThreshold` sinais seguidos de distração (padrão `2`, ou janela contínua configurável), exibe card não bloqueante com _"Adiar 1h"_, _"Dispensar"_, _"Retomar missão"_ ou _"Destravar em 5 min"_ (que reutiliza `usePomodoro().startSprint(taskId, 300)` na tarefa difícil/prioritária aberta, preservando o padrão de `120s` para o sprint de 2 min existente). Se houver Pomodoro/Combate rodando, **nunca** derruba o foco à força (`combo-breaker` automático proibido): pergunta antes se o usuário deseja registrar interrupção ou seguir focado.
- [x] **Motor de regras "Se-Então" nativo do app (Q7 — item 9):** schema estruturado `if_then_rules` já compatível com a Fase 13 (`trigger` + `action` + `cooldownMinutes` + `enabled`), operado por construtor visual + templates prontos em 1 clique. Gatilhos da Fase 11: `task-postponed` (adiar tarefa `N` vezes — adicionando contador real `postponeCount` quando `deadline` de tarefa aberta avança de dia), `time-of-day` (ex.: `21:00`), `distraction-streak` (`N` distrações seguidas), `low-checkin` (energia/humor abaixo de `X`) e `focus-interrupted`. Ações sempre como sugestão acionável em 1 clique: `suggest-decompose`, `suggest-upkeep`, `suggest-5min-sprint`, `suggest-small-wins` e `custom-message`.
- [x] **Check-in ultrarrápido EMA (5–10s) unificado e correlação determinística (Q8 — item 10):** opt-in (`emaEnabled`, padrão `false`), com 2 perguntas configuráveis escolhidas no catálogo `energy` (0–100), `mood` (0–100 / 5 níveis), `anxiety` (0–100) e `clarity` (0–100) — padrão `energy` + `anxiety`. Responder `energy` no EMA sincroniza automaticamente com `EnergyReaderService` no Backend e com `useWellbeingStore` / `scheduleCharacterRefresh()` no Frontend (atualizando ficha do Herói, gráfico de 7 dias e FSM de combate sem entrada dupla). A correlação `EMA × Produtividade` é calculada deterministicamente no Backend (taxa de conclusão de foco, minutos profundos e taxa de distração por faixa e turno do dia), exigindo amostra mínima `>= 5` registros antes de exibir conclusões.
- [x] **Arquitetura de UI sem 8ª sala (Q9):** preserva as 7 salas atuais de `GUILD_ROOMS`. Adiciona:
  1. Pílula global discreta `SentinelPill.vue` (pausa/retomada em 1 clique, captura rápida de contexto e EMA 2-cliques).
  2. Gaveta/modal diegética `VigilTowerDrawer.vue` (_Torre de Vigília_, com 3 abas: _Sinais & IA_, _Regras Se-Então_ e _EMA & Correlações_), acessível pela pílula e por atalho no **Gabinete do Dia (`/day`)**.
  3. Seção _Monitoramento & Privacidade_ em `SettingsDialog.vue`.

## Fatia 1: Privacidade, Sanitização, Allowlist/Denylist e Coleta de Sinais (itens 1, 2 e 3)

### Backend

- [x] **Configurações** (`settings.defaults.ts`, `settings.schema.ts`, `update-settings.dto.ts`):
  - `monitoringEnabled` (padrão `false`), `monitoringPaused` (padrão `false`), `monitoringIntervalMinutes` (`5..240`, padrão `30`), `monitoringAiMaxPerDay` (`0..500`, padrão `20`), `distractionStreakThreshold` (`1..10`, padrão `2`), `emaEnabled` (padrão `false`), `emaQuestions` (padrão `['energy', 'anxiety']`).
- [x] **Sanitizador determinístico puro** (`Backend/src/monitoring/rules/signal-sanitizer.util.ts`):
  - `sanitizeContextSignal(raw)`: remove URLs completas/query strings/fragmentos, e-mails, tokens/chaves (`Bearer`, `sk-`, hashes longos), CPFs/sequências numéricas sensíveis, caminhos locais (`C:\Users\...`, `/home/...`, `/Users/...`), colapsa espaços e trunca em `140` caracteres.
- [x] **Schemas Mongoose** (`Backend/src/monitoring/schemas/`):
  - `monitoring-privacy-rule.schema.ts` (`monitoring_privacy_rules`, com índice único `{ userId, pattern }` e `trackChanges('monitoring')`): `pattern`, `matchType` (`domain | app | keyword`), `recordSignal` (`boolean`), `allowAi` (`boolean`), `forcedLabel` (`productive | neutral | distracted | null`).
  - `context-signal.schema.ts` (`context_signals`, com `trackChanges('monitoring')`): `userId`, `source` (`manual | app | os-guardian`), `sanitizedText`, `categoryHint`, `classification` (`productive | neutral | distracted`), `confidence`, `rationale`, `classificationSource` (`privacy-rule | ai | heuristic | user-corrected`), `dayKey`, `occurredAt`.
- [x] **Live Updates & Serviços** (`Backend/src/monitoring/`):
  - Adicionar `'monitoring'` em `ChangeSource` (`change-feed.ts`) e `LiveView` (`views.ts`).
  - `MonitoringPrivacyService`: CRUD idempotente/atômico de regras e resolução de regra aplicável ao sinal.
  - `MonitoringSignalsService`: recebe sinais das 3 fontes (`manual`, `app`, `os-guardian`), sanitiza obrigatoriamente antes de persistir, aplica Denylist (`recordSignal: false` → descarta sem gravar) e registra no Mongo respeitando `tzOffsetMinutes`.
  - `MonitoringController`: `GET/POST/DELETE /monitoring/:userId/privacy-rules`, `POST /monitoring/:userId/signals`, `GET /monitoring/:userId/signals`, `POST /monitoring/:userId/toggle-pause`.
  - `MonitoringModule` registrado em `AppModule`.

### Frontend

- [x] Sincronizar dependências da worktree (`npm.cmd install` no Backend/Frontend se necessário) e inscrever `'monitoring'` em `liveStores.ts` / `useLiveUpdates.ts`.
- [x] `composables/useMonitoring.ts`: estado de monitoramento, pausa em 1 clique, timer de prompt discreto no intervalo configurado (respeitando Quiet Hours), envio sanitizado para `/monitoring/:userId/signals` e gestão de regras de privacidade.
- [x] `features/monitoring/components/SentinelPill.vue`: pílula global discreta montada com segurança em `app.vue` (sem `$fetch` desprotegido em testes), permitindo pausar/retomar e registrar contexto em 1 clique.
- [x] `features/settings/components/MonitoringSettingsSection.vue` em `SettingsDialog.vue`: controles opt-in, intervalo de captura e editor das regras com os 2 controles (_"Gravar?"_ e _"Enviar à IA?"_).

### Testes & Verificação da Fatia 1

- [x] Jest: unitário de `signal-sanitizer.util.ts` (URLs, tokens, e-mails, caminhos, CPFs, 140 chars) + regras Gravar/Enviar à IA; integração `monitoring-slice1.integration.spec.ts` com `MongoMemoryServer` (incluindo upsert atômico e Denylist descartando sem gravar); boot real do `AppModule`; suíte completa `npm.cmd test`, `tsc`, `lint`, `lint:deps` e `build`.
- [x] Vitest: `SentinelPill.vue`, `MonitoringSettingsSection.vue`, `useMonitoring.ts` e suíte completa `npx.cmd vitest run`, `vue-tsc`, `lint` e `lint:size`.
- [x] Verificação manual da Fatia 1 entregue e aprovada pelo usuário.

## Fatia 2: Classificação por IA, Confiança/Justificativa e Aprendizado por Feedback (itens 4, 5 e 6)

### Backend

- [x] **Prompt + Zod no `PromptRegistry`**:
  - Tipo `MonitoringClassifyPromptInput` em `Backend/src/ai/prompts/prompt-inputs.types.ts` (sem importar domínio, respeitando `ai-not-to-domain`).
  - Builder puro `Backend/src/ai/prompts/monitoring/classify-signal.prompts.ts` + registro `'monitoring.classify-signal'` em `prompt-catalog.ts` com schema Zod estrito (`classification`, `confidence`, `rationale`) e `maxOutputTokens: 1024`.
- [x] **`SignalClassifierService` e Feedback**:
  - Ordem estrita de avaliação: 1º regras locais/privacidade (custo zero de IA) → 2º Gemini via `PromptRegistry` (injetando missão ativa/projeto + até 6 correções recentes/similares como _few-shot_ compacto, respeitando `monitoringAiMaxPerDay` e regras `allowAi: false`) → 3º fallback heurístico determinístico local.
  - Endpoint `PATCH /monitoring/:userId/signals/:signalId/feedback`: atualiza sinal (`classificationSource: 'user-corrected'`), guarda correção para _few-shot_ e cria/atualiza regra local opcional em 1 clique.

### Frontend

- [x] `features/monitoring/components/VigilTowerDrawer.vue` (Gaveta _Torre de Vigília_) com Aba 1 **Sinais & IA**:
  - Lista de sinais sanitizados com badge de categoria (`Produtivo | Neutro | Distração`), barra/percentual de confiança (`0–100%`) e justificativa curta (_"por que foi distração?"_).
  - Popover/botões de correção em 1 clique com opção _"Criar regra local para não gastar IA"_.
- [x] Atalho discreto para abrir a _Torre de Vigília_ pela `SentinelPill.vue` e pelo **Gabinete do Dia (`/day`)**.

### Testes & Verificação da Fatia 2

- [x] Jest: `prompt-registry.spec.ts`, respeito a `monitoringAiMaxPerDay` e `allowAi: false`, rejeição de saída inválida no Zod com fallback local, aprendizado _few-shot_ + criação de regra local no feedback, integração completa com `MongoMemoryServer` e boot do `AppModule`; suíte completa `npm.cmd test`, `tsc`, `lint`, `lint:deps` e `build`.
- [x] Vitest: `VigilTowerDrawer.vue` (exibição de confiança, justificativa e fluxo de correção), suíte completa `npx.cmd vitest run`, `vue-tsc`, `lint` e `lint:size`.
- [x] Verificação manual da Fatia 2 entregue e aprovada pelo usuário.

## Fatia 3: Intervenções Leves ("Sem Capataz"), Sprint de 5 min e Regras "Se-Então" (itens 7, 8 e 9)

### Backend

- [x] **Contador real de adiamentos (`postponeCount`) em `Task`**:
  - Adicionar `postponeCount` em `task.schema.ts`, `task.types.ts` e `task-record.mapper.ts`; incrementar atomicamente e emitir evento de domínio quando `deadline` de tarefa aberta avançar de dia.
- [x] **Schemas e Serviços de Intervenção e Regras "Se-Então"**:
  - `if-then-rule.schema.ts` (`if_then_rules`, compatível com Fase 13: `trigger`, `action`, `cooldownMinutes`, `enabled`, `lastTriggeredAt`) e `intervention-log.schema.ts` (`intervention_logs`, com status `pending | snoozed | dismissed | accepted` e snooze atômico).
  - `IfThenRulesService`: CRUD + avaliação de `task-postponed`, `time-of-day`, `distraction-streak`, `low-checkin` e `focus-interrupted`, respeitando cooldown anti-spam.
  - `InterventionEngineService`: detecta sequência/período contínuo de distração, seleciona tarefa difícil aberta prioritária para sugerir desbloqueio em 5 min e **nunca** dispara `combo-breaker` automático no motor de combate.
  - Rotas `GET/POST/PATCH/DELETE /monitoring/:userId/if-then-rules` e `GET/POST /monitoring/:userId/interventions/*` (`snooze`, `dismiss`, `accept`).

### Frontend

- [x] `composables/usePomodoro.ts`: adicionar parâmetro opcional `durationSeconds = 120` em `startSprint(taskId, durationSeconds)` mantendo 100% de compatibilidade com os testes do sprint de 2 min e habilitando `300s` (5 min).
- [x] `features/monitoring/components/GentleInterventionCard.vue`: card flutuante não bloqueante com _"Retomar missão"_, _"Destravar em 5 min"_, _"Adiar 1h"_ e _"Dispensar"_; se houver foco/combate ativo, pergunta gentilmente antes de registrar interrupção.
- [x] Aba 2 **Regras Se-Então** na `VigilTowerDrawer.vue`: construtor visual estruturado + templates prontos em 1 clique.

### Testes & Verificação da Fatia 3

- [x] Jest: incremento real de `postponeCount` ao adiar tarefa, disparo e cooldown das regras Se-Então, seleção de tarefa difícil para 5 min, garantia de nunca disparar `combo-breaker` automático em combate ativo, integração completa com `MongoMemoryServer` e boot do `AppModule`; suíte completa `npm.cmd test`, `tsc`, `lint`, `lint:deps` e `build`.
- [x] Vitest: `GentleInterventionCard.vue`, sprint de 5 min convivendo com sprint de 2 min em `use-pomodoro.spec.ts`, construtor de regras Se-Então, suíte completa `npx.cmd vitest run`, `vue-tsc`, `lint` e `lint:size`.
- [x] Verificação manual da Fatia 3 entregue e aprovada pelo usuário.

## Fatia 4: Check-in Ultrarrápido EMA (5–10s), Correlação com Produtividade e Fechamento (item 10)

### Backend

- [x] **Schema, Correlação e Serviço EMA**:
  - `ema-checkin.schema.ts` (`ema_checkins`): `userId`, `answers` (`Record<'energy' | 'mood' | 'anxiety' | 'clarity', number>`), `dayKey`, `dayPart` (`morning | afternoon | evening | night`), `occurredAt`.
  - `Backend/src/monitoring/rules/ema-correlation.util.ts` (puro): calcula correlação determinística `EMA × Produtividade` (taxa de conclusão de foco, minutos profundos e taxa de distração por faixa e turno), exigindo amostra mínima `>= 5` registros antes de emitir conclusões.
  - `EmaService`: grava check-in, sincroniza `energy` com `EnergyReaderService.recordManual`, dispara gatilho `low-checkin` nas regras Se-Então e entrega resumo + correlações.
  - Rotas `POST /monitoring/:userId/ema` e `GET /monitoring/:userId/ema/summary`.

### Frontend

- [x] `features/monitoring/components/EmaQuickPrompt.vue`: check-in de 2 cliques (5–10s) com as 2 perguntas configuradas (padrão `energy` + `anxiety`), integrado à `SentinelPill.vue` e sincronizado com `useWellbeingStore` + `scheduleCharacterRefresh()`.
- [x] Seletor das 2 dimensões EMA em `MonitoringSettingsSection.vue` e Aba 3 **EMA & Correlações** na `VigilTowerDrawer.vue` (exibindo aviso de amostra mínima quando `< 5` registros).

### Testes & Fechamento

- [x] Jest: sincronia `EMA -> EnergyReaderService`, gatilho `low-checkin`, cálculo determinístico de correlação abaixo e acima de 5 amostras, integração completa com `MongoMemoryServer` e boot do `AppModule`; suíte completa `npm.cmd test`, `tsc`, `lint`, `lint:deps` e `build`.
- [x] Vitest: `EmaQuickPrompt.vue` (2 cliques), sincronia com `wellbeing`, Aba 3 de correlações; suíte completa `npx.cmd vitest run`, `vue-tsc`, `lint` e `lint:size`.
- [x] Fechamento: marcar as 10 linhas individuais + linha de resumo da Fase 11 em `Project/REQUISITOS.md`; criar `Project/adr/018-phase-11-assisted-monitoring-and-ema.md` e registrar em `Project/adr/README.md`.
- [x] Verificação manual da Fatia 4 e fechamento final aprovados pelo usuário.
