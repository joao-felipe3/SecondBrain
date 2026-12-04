# Plano de implementação — Fase 5 (Produtividade Avançada)

> **Criado em:** 03/12/2026
> **Requisitos:** `REQUISITOS.md`, seção "Fase 5" (22 itens; os 3 do calendário já estão feitos, restam **19**)
> **Estado (03/12/2026):** Ondas 0, A, B, C e D implementadas, com PRs #47 a #51 e QA visual aprovado; falta o item 18 (celular) e as decisões D-10, D-14 e D-16 (seção 13). Este documento é o checklist; cada onda fecha com PR, testes e a atualização do `REQUISITOS.md`.

## 1. Decisões já tomadas

| Tema               | Decisão                                                                                                                                                                               |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Divisão da entrega | Em **ondas**, núcleo primeiro: A (capturar e achar), B (executar), C (decidir), D (lembrar e rever).                                                                                  |
| Notificações       | **Notificação do navegador** (API `Notification`, com o app aberto) mais os avisos em pergaminho do app. Sem service worker nem push.                                                 |
| Inteligência       | **Regras primeiro, IA opcional** nas decisões do dia (itens 10, 11 e 22): pontuação determinística, grátis e testável; o Gemini só explica ou refina, sob demanda (créditos finitos). |
| Quick Add          | **Híbrido, com IA desde o desenho** (itens 4 e 5): regras locais mostram a prévia na hora e servem de plano B; a IA interpreta o texto ao confirmar. Ver a seção do item.             |
| Prazo              | Continua **só data** (sem horário). O horário fica para a Fase 9. Ver a seção 1.1.                                                                                                    |
| Arte               | Nenhuma arte nova: reaproveitar pergaminho, selo, ampulheta e a cena existente. Esta fase não gasta Gemini com imagens.                                                               |

### 1.1 Prazo sem horário (decisão de 03/12/2026)

Hoje o prazo é só um dia: o seletor cria a data à meia-noite local, que no Brasil vira 03:00Z. O horário de verdade (timeboxing, âncoras de hábito, ritmo ultradiano) é da **Fase 9** e da **14**; fazer o modelo agora seria projetá-lo antes de saber o que elas pedem. Dos 19 itens pendentes, só o lembrete de prazo (15) e os blocos de execução (22) sentem falta, e ambos funcionam bem por dia.

**O que fazemos nesta fase (barato, sem mudar os dados):**

- Uma função só para "quando vence": `dueMoment(task)` devolve hoje o **fim do dia local** do prazo. Lembretes, pontuação, risco e replanejamento passam todos por ela; quando houver horário, muda-se um lugar só.
- **Sempre comparar por dia local** (`taskDayKey`), nunca pela data em UTC (já houve esse bug nos hábitos).
- Endpoints novos recebem o **`date` do cliente** (o dia local de quem usa), nunca calculam "hoje" no servidor.
- Lembrete de prazo **por dia, com hora do aviso configurável** (ex.: 9h do dia do prazo ou da véspera), no lugar do "X minutos antes". `notificationTimeBeforeDueMinutes` fica como legado, sem efeito até haver horário.
- Blocos sugeridos (item 22) em **pomodoros por dia**, sem relógio: "faça estas 2 tarefas hoje, 6 pomodoros".

**O que fica para quando o horário chegar** (Fase 9): campos **opcionais e separados** do `deadline`, que continua sendo "o dia do prazo": `dueTime` (hora limite dentro do dia), `scheduledStart` e `durationMin` (o bloco planejado). Por serem opcionais, não pedem migração. Com eles vêm a grade de horas na semana do calendário, o lembrete "N minutos antes" e os blocos com horário. A tarefa já tem um campo `notification` (data de lembrete por tarefa, com seletor no formulário), que pode ser a base de lembretes personalizados.

## 2. O que já existe e será reaproveitado

| Necessidade                        | O que há hoje                                                                                                                                                                                                                                                                                                                                                   |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Calendário, hoje e próximos 7 dias | Feito (itens 1 a 3): quadro, semana, agenda no rolo, reagendar por arrasto (`features/calendar/`).                                                                                                                                                                                                                                                              |
| Filtros                            | `composables/utils/taskFilters.ts` (`matchesTaskFilters`, só prioridade hoje), usado em `KanbanBoard.vue` e `Main.vue`.                                                                                                                                                                                                                                         |
| Estado e API de tarefas            | `stores/task.ts` (todas as tarefas carregadas no cliente), `GET /tasks` sem filtro nem busca, `PATCH /tasks/:id`, `PATCH /tasks/:id/status`.                                                                                                                                                                                                                    |
| Pomodoro                           | `pomodorosPlanned`/`pomodorosDid` na tarefa e `PATCH /tasks/:id/increment-pomodoro`. **Não há registro de sessões.**                                                                                                                                                                                                                                            |
| Ampulheta                          | `UiHourglass.vue` e a simulação de areia de `CalendarHourglass.vue` / `useHourglassSand.ts`.                                                                                                                                                                                                                                                                    |
| Notificações                       | Permissão e `new Notification(...)` nos lembretes de hábito em `TasksMural.vue`; `stores/alerts.ts`, `/alerts` e `AlertsService` no Backend; `NoticeHost`.                                                                                                                                                                                                      |
| Configurações                      | `Backend/src/settings` (`GET/PATCH /settings/:userId`, hoje: `silenceNotifications`, `soundEnabled`, `notificationTimeBeforeDueMinutes`) e `useSettings.ts`.                                                                                                                                                                                                    |
| Regras do Kanban                   | `features/tasks/composables/kanbanRules.ts` (`getMoveBlockReason`) e `useKanbanDrag.ts`; status `todo`, `doing`, `review`, `done`.                                                                                                                                                                                                                              |
| Inatividade                        | `@vueuse/nuxt` já instalado (`useIdle`).                                                                                                                                                                                                                                                                                                                        |
| IA no Backend                      | `GeminiExecutorService.generateContent` (modo JSON, modelo padrão gratuito `gemma-4-31b-it`, modelo de reserva, repetição no limite de uso), um `*-ai.service.ts` por funcionalidade em `ai/services/tasks/`, `extractJsonObject` e esquemas de validação, e `POST /tasks/micro/suggest-estimates`. Em teste o executor lança erro: os testes sempre o simulam. |
| Recorrência e hábitos              | `TaskRecurringRule`, `POST /tasks/habit/create`, `habits.controller.ts`.                                                                                                                                                                                                                                                                                        |
| Sons                               | `composables/audio/` (motor + um módulo por sala).                                                                                                                                                                                                                                                                                                              |

**Lacunas reais:** não há Quick Add, busca, modelos, limite de WIP, registro de sessões, pontuação do dia, revisão semanal nem detecção de inatividade.

## 3. Onda 0 — Fundação (concluída em 03/12/2026)

Só o que mais de uma onda usa. Os controles novos da tela de configurações **entram junto com cada onda**, para não mostrar opções sem efeito.

- [x] **Configurações estendidas no Backend** (`settings`): `wipLimit` (3; 0 desliga), `pomodoroFocusMin` (25), `pomodoroShortBreakMin` (5), `pomodoroLongBreakMin` (15), `idleMinutes` (30), `dailyCapacityMinutes` (240), `notifyDeadline` (ligado), `notifyIdle` (desligado), `lastWeeklyReviewAt`. Padrões e faixas em `settings.defaults.ts`; fora da faixa o serviço arredonda e limita; tipo errado é ignorado; DTO valida.
- [x] **`useSettings` tipado e compartilhado** (`composables/useSettings.ts`): um estado para o app inteiro, `effective` (o que veio do servidor completado com os padrões, então contas antigas já têm todos os campos), `ensureSettings()` que busca uma vez só e `userId` opcional.
- [x] **`userId` com fonte única** (`composables/utils/userId.ts`): `localStorage.userId` ou `default-user`; o `Sidebar` passou a usá-la.
- [x] **Notificação do navegador** (`composables/ui/browserNotify.ts`): `notifyUser` (navegador, com plano B no aviso em pergaminho), `showBrowserNotification`, `requestNotificationPermission` e `createDailyLog` (não avisar duas vezes no mesmo dia).
- [x] **Lembretes de hábito do mural** passaram a usar esse módulo (`features/tasks/composables/habitReminders.ts`) e agora **respeitam "Silenciar notificações"** das configurações, que antes só valia para uma chave local dos hábitos. O dia do registro passou a ser o **dia local** (antes era o dia em UTC, que virava às 21h no fuso do Brasil).
- [x] Testes: Backend (Jest) para serviço, limites e DTO; Frontend (Vitest) para `useSettings`, `browserNotify`, `userId` e `habitReminders`. Validados por quebras propositais.
- [ ] **Adiado para a Onda A:** `savedViews[]` (a forma depende dos filtros definidos lá).
- [ ] **Adiado para cada onda:** os controles na tela de configurações (WIP e Pomodoro na B, capacidade na C, avisos e inatividade na D).

**Esforço:** pequeno. **Fechar a onda:** suíte, build, PR.

## 4. Onda A — Capturar e achar (itens 4 a 9)

**Entrega:** criar uma tarefa numa linha, achar qualquer coisa e voltar a uma visão com um toque.

### A.0 — Datas do prazo (primeiro, porque tudo usa o prazo)

- [x] `taskDates.ts` com `taskDayKey(task)`, `dueMoment(task)` (fim do dia local), `daysUntilDue(task, hoje)` e `isOverdue(task, hoje)`; o "hoje" é sempre um argumento, para os testes e para o `date` dos endpoints.
- [x] Trocar as comparações de data soltas (filtros, `calendarDays.ts`, mural) por essas funções; mapear com busca antes de mexer.
- [x] Testes: prazo à meia-noite local (03:00Z no Brasil) continua no mesmo dia local; virada de mês e de ano; "hoje" no último minuto do dia; tarefa sem prazo.
- [x] Regra para endpoints novos: recebem `date` (YYYY-MM-DD local) e nunca calculam "hoje" no servidor.

### Item 8 — Filtros e ordenação (base das outras)

- [x] Estender `taskFilters.ts`: status, dificuldade, projeto, faixa de prazo; ordenação por prazo, prioridade, dificuldade e criação.
- [x] Painel de filtros no mural no estilo de guilda (gaveta em pergaminho) e filtros próprios no calendário (projeto, status, prioridade, dificuldade), independentes dos do mural. _(o controle ainda não existe no `CalendarMobile`)_
- [x] Testes: `matchesTaskFilters` e a ordenação (casos de borda: sem prazo, prioridade ausente); componente do painel.

### Item 7 — Busca em tarefas e projetos

- [x] `useSearch` (cliente): normaliza acento e caixa, pontua nome acima de descrição, junta `taskStore` + `projectStore`. Como o store já tem todas as tarefas, **a primeira versão é no cliente**.
- [x] UI: caixa de busca no mural e atalho global (`/` ou `Ctrl+K`) com lista de resultados que abre a tarefa ou o projeto.
- [ ] Backend (opcional, só se a lista crescer): `GET /tasks/search?q=` com índice de texto do Mongo (sem sensibilidade a acento). Decidir após medir. _(não feito de propósito: a busca é só no cliente (D-05))_
- [x] Testes: normalização, ordem dos resultados, resultado vazio, atalho.

### Item 9 — Visões salvas

- [x] Guardar `savedViews[]` nas configurações (filtros + ordenação + nome); visões de fábrica: "Hoje", "Esta semana", "Backlog".
- [x] UI: seletor de visões no painel de filtros; salvar, renomear e apagar.
- [x] Testes: serialização dos filtros, visões de fábrica não apagáveis.

### Itens 4 e 5 — Quick Add com regras e IA

**Desenho: duas camadas, e a IA nunca grava sozinha.**

1. **Regras locais** (`parseQuickAdd`, função pura): rodam enquanto se digita, são instantâneas, gratuitas e funcionam offline. Mostram a prévia dos campos reconhecidos e são o **plano B** quando a IA falha ou está sem limite.
2. **IA** (Gemini, no Backend): interpreta o texto ao confirmar, ou quando o usuário pede. Entende o que as regras não pegam ("semana que vem", "depois da prova", "toda segunda", nomes de projeto aproximados) e pode propor o esforço e os passos. A resposta é um **rascunho** no cartão de confirmação; o usuário revisa e confirma com Enter.

**Etapa 1 — regras locais (também serve de plano B)**

- [x] `parseQuickAdd(texto, hoje)`, pt-BR: datas ("hoje", "amanhã", "sexta", "dia 15", "15/12", "em 3 dias"), prioridade ("!alta", "!1"), projeto ("#nome"), esforço ("2p", "30min"). Devolve os campos e o que foi reconhecido, para destacar na tela. Usa as funções do A.0.
- [x] Padrões do item 4: prazo hoje, 1 pomodoro, prioridade média, projeto atual do filtro.
- [x] Testes: tabela grande de frases (virada de mês e ano, dia da semana igual a hoje, texto sem nada reconhecível, só espaços).

**Etapa 2 — IA no Backend**

- [x] `POST /tasks/quick-add/parse`: recebe `text`, `today` (dia local do cliente), a lista de projetos (`id`, `name`), os padrões e o resultado das regras locais. Devolve `draft` (`name`, `deadline` como dia, `priority`, `difficulty`, `pomodorosPlanned`, `project`, `checklist?`, `recurrence?`) mais `confidence` e `reasons`.
- [x] `quick-add-ai.service.ts` em `ai/services/tasks/`, sobre `GeminiExecutorService.generateContent` em modo JSON: modelo padrão gratuito, temperatura baixa (≈0,1), poucos tokens de saída (≈400). O prompt leva a data de hoje, o dia da semana, os projetos e os campos permitidos.
- [x] **Validar a saída como dado não confiável**: esquema; prioridade e dificuldade dentro da faixa; data válida; projeto só se estiver na lista enviada (senão `null`); campos desconhecidos descartados; JSON cortado ou quebrado cai no plano B.
- [x] **Custo sob controle (créditos finitos):** só ao confirmar ou por pedido, nunca a cada tecla; o modo padrão é "automático" (usa a IA só quando as regras deixaram campo vazio ou houve ambiguidade); contador diário (`quickAddAiMaxPerDay`, padrão 30, configurável); cache do mesmo texto no mesmo dia; **erro de limite ou de crédito (402) não é contornado**: volta às regras locais com o aviso "IA indisponível, usei as regras".
- [x] Testes: executor sempre simulado (em teste ele lança erro); resposta válida, JSON quebrado ou cortado, projeto inventado, data impossível, prioridade fora da faixa, campo extra, limite diário atingido, falha do Gemini.

**Etapa 3 — interface**

- [x] Campo de uma linha no mural e no cartão rápido do calendário: prévia das regras enquanto digita; Enter confirma; botão ✨ (e atalho) pede a IA; o cartão de rascunho mostra os campos propostos, destaca o que a IA preencheu e deixa editar antes de criar.
- [x] Atalho global para abrir o Quick Add de qualquer sala.
- [x] Estados: pensando, IA indisponível (usou as regras), rascunho pronto, erro ao criar.
- [x] Testes de componente: digitar e ver a prévia, Enter só com regras, pedir a IA, editar o rascunho, falha da IA, falha ao criar.

**Etapa 4 — extras da IA (depois que o núcleo estiver estável)**

- [x] Quebrar a tarefa em passos curtos no checklist: `+passo` na frase, checklist editável no rascunho e "✨ Sugerir passos" (a IA propõe passos para o nome do rascunho, sob demanda e na cota diária).
- [x] Reconhecer recorrência pelas regras ("todo dia", "toda segunda", "todo domingo", "dias úteis", "toda semana", "a cada 2 semanas", "todo mês") e criar como hábito pelo `habit/create`; "toda manhã/tarde/noite" continuam com a IA.
- [x] **Várias tarefas numa linha**, separadas por `;` (ou quebra de linha): um rascunho de cada vez ("Tarefa 1 de 3", "Criar e próxima", "Pular esta"). A separação por " e " fica de fora (ambígua).

**Verificação com a IA de verdade:** poucas chamadas (até 5), no modelo gratuito, só com a sua aprovação, olhando as respostas antes de repetir. Os testes automáticos nunca chamam o Gemini.

### Item 6 — Modelos

- [x] Backend: entidade `Template` (tarefa, projeto ou hábito: campos padrão + checklist), CRUD em `tasks`.
- [x] UI: "Salvar como modelo" e "Usar modelo" no `TaskForm` (usar só ao criar) e no Quick Add; modelos de hábito (regra de repetição, meta e categoria) criam pelo `habit/create`; "Gerenciar" no Quick Add para renomear e apagar modelos.
- [x] Testes: Jest do CRUD; aplicar um modelo gera a tarefa com checklist.

**Esforço:** médio a grande. A maior parte é o Quick Add com IA (etapas 2 e 3) e a busca; o A.0 vem primeiro e é pequeno.

**Fechar a onda:** suíte, build, quebras propositais no parser e nos filtros, atualizar `REQUISITOS.md` (itens 4 a 9), PR. _(03/12/2026: feito na `feat/phase5-wave-a`; falta o PR e o QA visual.)_

## 5. Onda B — Executar (itens 12, 13, 14, 19, 20)

**Entrega:** escolher uma tarefa, rodar um pomodoro com a ampulheta, entrar em modo foco e registrar a sessão.

### Item 13 — Pomodoro com tarefa ativa e registro de sessões

- [x] Backend: coleção `PomodoroSession` (`taskId`, `startedAt`, `endedAt`, `plannedMin`, `actualMin`, `kind` foco/pausa, `completed`, `switchReason?`) e rotas `POST /pomodoro/sessions`, `GET /pomodoro/sessions?from&to&taskId`. Ao completar um foco, incrementar `pomodorosDid` (reaproveita `increment-pomodoro`).
- [x] `usePomodoro`: máquina de estados (foco, pausa curta, pausa longa a cada 4); **tempo calculado por relógio (`Date.now`), não por contagem de ticks**, para sobreviver a aba em segundo plano; estado salvo em `localStorage` para sobreviver a recarregar.
- [x] UI: painel flutuante em pergaminho; play do cartão, painel e Plano do dia abrem a tela de foco (relógio em anel e checklist marcável); som de fim para foco, pausa e sprint (segue "habilitar som" e "silenciar"). A ampulheta foi descartada (D-12, D-13).
- [x] Testes: máquina de estados (virada de pausa longa, pausa e retomada, relógio adiantado), persistência, componente.

### Item 14 — Modo foco

- [x] Tela de foco própria (estado em `useFocusMode`, não em `uiGuild`): salão escuro, relógio em anel, missão, descrição e checklist marcável na lateral; esconde a navegação de salas; `Esc` sai.
- [x] Contagem regressiva no título da aba.
- [x] Testes: entrar e sair, bloqueio da navegação global durante o foco (e liberação ao terminar).

### Item 12 — Limite de WIP

- [x] Regra em `kanbanRules.ts` (`getMoveBlockReason`-like, mas **suave**): ao mover para "Em Andamento" acima de `wipLimit`, mostrar aviso em pergaminho com "mover mesmo assim"; contador "2/3" no cabeçalho da coluna.
- [x] Alerta também ao iniciar um pomodoro numa tarefa fora de "Em Andamento".
- [x] Testes: limite exato, limite 0 (desligado), tarefa já em andamento, hábitos.

### Item 19 — Razão de troca de tarefa ativa

- [x] Ao trocar a tarefa ativa com sessão em andamento, pedir razão (urgência real, bloqueio, energia caiu, interrupção externa); gravar em `switchReason` na sessão.
- [x] Testes: troca sem sessão (não pergunta), troca com sessão, cancelar a troca.

### Item 20 — "Começar em 2 minutos"

- [x] "Começar em 2 minutos": o painel sugere o primeiro passo pendente (ou "Começar por 2 minutos"), editável; se não for um passo já pendente, entra no começo do checklist antes do sprint de 2:00.
- [x] Testes: sem checklist, com checklist, sprint não conta como pomodoro.

**Esforço:** médio a grande (o registro de sessões é a peça nova; o resto é UI sobre ele).

**Fechar a onda:** suíte, build, teste manual do cronômetro com a aba em segundo plano, atualizar `REQUISITOS.md` (itens 12, 13, 14, 19, 20), PR. _(03/12/2026: feito na `feat/phase5-wave-b`; falta o PR, o teste manual do cronômetro e o QA visual.)_

## 6. Onda C — Decidir (itens 10, 11, 21, 22)

**Entrega:** a agenda do dia diz o que fazer primeiro, o que está em risco e como encaixar blocos. Tudo por regras; a IA só explica, sob demanda.

### Item 10 — Top tarefas do dia

- [x] Backend: `GET /day-plan?date=&capacityMinutes=&tzOffsetMinutes=` (módulo de Projetos, `day-plan.util.ts` + `DayPlanService`): atraso, proximidade do prazo, prioridade, andamento, esforço restante, onda atual do projeto (atual sobe, distante desce), prazo do projeto, dependências (bloqueada perde pontos e sai do top; quem libera outras ganha) e a razão de cada pontuação. Pesos num único objeto (`DAY_PLAN_WEIGHTS`). O cliente mostra o cálculo local na hora e troca pelo do servidor (`useDayPlan`).
- [x] UI: aba "Plano" no rolo da agenda do calendário (para o dia selecionado) e o diálogo Plano do dia, com a mesma fonte.
- [x] Botão "Explicar com IA" (`POST /day-plan/explain`): manda só nomes e razões do topo, devolve um resumo e uma frase por tarefa; até 10 por dia, com cache, sem repetir erro de crédito e respeitando a IA desligada.
- [x] Testes: pesos (atrasada > prazo hoje > prazo amanhã), empate estável, sem tarefas, tarefa bloqueada por dependência.

### Item 21 — "Modo hoje minimalista"

- [x] Limitar a lista "Hoje" a 7 itens com "mais N" recolhido; alternância "Lista Hoje curta" nas configurações.
- [x] Testes: 6, 7 e 8 itens; recolher e expandir.

### Item 11 — Tarefas em risco e replanejamento

- [x] Em risco = prazo hoje ou amanhã sem iniciar, ou atrasada (contado em **dias**); `POST /day-plan/alerts` cria um alerta por tarefa e por dia em `/alerts` (o app o chama uma vez por dia, com risco, ao abrir o plano de hoje).
- [x] Sugestão de replanejamento: próximos dias com capacidade livre (usa `dailyCapacityMinutes` e o que já está agendado); aplicar chama o reagendar do calendário (item 2).
- [x] UI: selo de risco no cartão e ação "Replanejar" com a data sugerida.
- [x] Testes: limiares, dias sem capacidade, fim de semana, idempotência do alerta (não duplicar).

### Item 22 — Blocos de execução sugeridos (1 a 3)

- [x] Sobre a pontuação do item 10 e a capacidade do dia, propor de 1 a 3 blocos (tarefa + duração em **pomodoros do dia**, sem horário); são **sugestões**, não agendamentos; aceitar um bloco inicia o pomodoro (Onda B).
- [x] Energia: por ora, só a capacidade configurada (a energia biológica é da Fase 14).
- [x] Testes: capacidade menor que a menor tarefa, dia cheio, nenhuma tarefa.

**Esforço:** médio. O risco está em calibrar os pesos; deixá-los num único objeto de configuração e cobri-los com testes de tabela.

**Fechar a onda:** suíte, build, atualizar `REQUISITOS.md` (itens 10, 11, 21, 22), PR. _(03/12/2026: feito na `feat/phase5-wave-c`; falta o PR e o QA visual.)_

## 7. Onda D — Lembrar e rever (itens 15, 16, 17)

**Entrega:** o app avisa do prazo, percebe que você parou e conduz a revisão da semana.

### Item 15 — Notificações de prazo

- [x] Configurações novas, com os controles na tela: `deadlineReminderHour` (0 a 23, padrão 9) e `deadlineReminderLeadDays` (0 = no dia do prazo, 1 = na véspera). `notificationTimeBeforeDueMinutes` fica como legado, sem efeito (a tarefa não tem horário).
- [x] `useDeadlineReminders`: ao abrir o app e a cada poucos minutos, a partir de `deadlineReminderHour`, procura tarefas cujo dia local do prazo é o dia do aviso (`taskDayKey`); dispara `notifyUser` (Notification + pergaminho); **dedupe** por tarefa e prazo com `createDailyLog`.
- [x] Pedir a permissão do navegador num momento claro (botão nas configurações), com texto de que só avisa com o app aberto.
- [x] Respeitar `silenceNotifications` e `notifyDeadline`.
- [x] Testes: relógio simulado, antes e depois da hora do aviso, véspera e dia do prazo, dedupe, permissão negada (cai no aviso do app), silenciado, tarefa sem prazo.

### Item 16 — Inatividade

- [x] `useIdleNudge` com `useIdle` (`@vueuse`): após `idleMinutes` sem atividade e com tarefa em "Em Andamento", sugerir a retomada ("Voltar para X?"); some ao voltar.
- [x] Respeitar `notifyIdle` e não disparar durante um pomodoro ou pausa.
- [x] Testes: limiar, durante pomodoro, configuração desligada.

### Item 17 — Revisão semanal

- [x] Fluxo em etapas, no estilo de guilda: (1) atrasadas (replanejar ou encerrar), (2) backlog sem prazo (datar ou descartar), (3) em andamento parado (voltar ou mover), (4) prévia da próxima semana; ao fim grava `lastWeeklyReviewAt`.
- [x] Lembrete quando passam 7 dias da última revisão.
- [x] Onde mora: diálogo global em pergaminho (tecla R e botão no Plano do dia), em cinco passos: retrospectiva da semana, metas e ritmo dos projetos, atrasadas, sem prazo e próxima semana.
- [x] Retrospectiva (`GET /weekly-review`): tarefas concluídas, foco por dia e por projeto, pomodoros e focos interrompidos, dias ativos; ritmo de cada projeto com meta (previsão de término, horas da semana contra a meta semanal, o que falta e um conselho curto).
- [x] Testes: cada etapa com lista vazia, ações em lote, gravar a data.

**Esforço:** médio.

**Fechar a onda:** suíte, build, atualizar `REQUISITOS.md` (itens 15, 16, 17), PR. _(03/12/2026: feita na `feat/phase5-wave-d`; falta o PR e o QA visual.)_

## 8. Item 18 — Móvel e desktop (vale para todas as ondas)

Não é uma onda: é critério de pronto de cada item de interface.

- [x] Cada tela nova tem layout móvel: `ScrollPanel` com margens próprias em tela estreita, diálogos em quase toda a largura, prancha do mural com "Novo Contrato" numa linha e as ferramentas em três colunas (44 px de toque), filtros do calendário no cabeçalho do `CalendarMobile`, botão ⏳ acima das barras de baixo. _(feito no código e nos testes; falta conferir no celular de verdade)_
- [ ] Testar fora de 16:9 (a janela de uso é mais larga); conferir que a arte passa do palco sem `overflow: hidden`.
- [ ] Alvos de toque com tamanho confortável; Quick Add e Pomodoro usáveis com o teclado virtual aberto.

## 8.1 Linha do tempo após o roteiro da noite (03/12/2026)

Feito depois de `Project/PHASE5_OVERNIGHT_REPORT.md`, na `feat/phase5-wave-d` (PR #51):

- **Calendário:** filtros próprios (`useCalendarFilters`, `CalendarFilters.vue`).
- **Projetos:** prazos progressivos das tarefas de uma onda (`wave-task-schedule.util.ts`) e "Regenerar tarefas" (`POST /projects/:id/waves/:waveId/reset-detail`).
- **Projeto Cotidiano** (`kind: routine`, `POST /projects/routine`): padrão das tarefas avulsas; some da Biblioteca e dos prazos do calendário.
- **Quick Add:** `#projeto` por qualquer palavra do nome; `+passo` e checklist editável.
- **Correção:** a API de tarefas devolve só `id`; a edição criava uma tarefa nova. A store agora mantém `_id` e `id`, e criar faz upsert por id.
- **Interface:** `ScrollPanel` (pergaminho reutilizável) em Filtros, Configurações e Plano do dia; barra de ferramentas do mural com Lembretes e Alertas separados dos filtros; painel do pomodoro em pergaminho; tela de foco aberta pelo play; modo escuro removido das configurações; ampulheta dos cartões removida.

## 9. Regras de trabalho

- **Testes antes da lógica** nos pontos de regra (parser, pontuação, máquina do pomodoro, WIP): função pura primeiro, depois a tela.
- **Quebras propositais** nos testes de regra, como nos componentes grandes da Fase 4; rodar o vitest pelo PowerShell, com `C:\` maiúsculo.
- **Uma branch e um PR por onda** (`feat/phase5-wave-a` etc.), com os checks do GitHub (Node 20) antes do merge.
- **Commits** em inglês, no formato Conventional Commits, linhas até 100 caracteres.
- Depois de cada onda: atualizar `REQUISITOS.md` (marcar os itens e recalcular o resumo) e este arquivo.
- **Nunca chamar o Gemini nos testes** (o executor já lança erro em ambiente de teste): sempre simulá-lo. Verificação real, só poucas chamadas no modelo gratuito e com aprovação; erro de crédito (402) não se contorna.
- Pesos e limiares de regras ficam num único lugar, com testes de tabela, para ajustar sem caçar números pelo código.

## 10. Perguntas em aberto

- [x] **`userId`:** não há login. O id vem de `localStorage.userId` ou `default-user` (agora em `getUserId()`). Se um dia houver autenticação, é o único lugar a trocar.
- [x] **Prazo com hora:** a tarefa tem **só data** (o seletor cria a data à meia-noite local). Consequências para as ondas C e D: o lembrete de prazo dispara por dia (antes do dia do prazo ou no próprio dia, em horário configurável) em vez de "X minutos antes"; os blocos sugeridos são por dia, não por horário. Hoje a configuração `notificationTimeBeforeDueMinutes` não tem como funcionar com prazo sem hora.
- [ ] **Onde moram** a revisão semanal e a busca: livro na sala de campanhas, balcão do saguão, ou aba no mural?
- [ ] **Busca no servidor:** só se o volume de tarefas pedir; decidir após medir na Onda A.
- [ ] **Modelos:** compartilhados entre projetos ou por projeto?
- [ ] **Quick Add com IA:** o limite diário de 30 chamadas e o modo "automático" como padrão servem? Qual modelo usar (o gratuito padrão `gemma-4-31b-it`, ou o de reserva `gemini-2.5-flash-lite` quando ele falhar)?
- [ ] **Várias tarefas numa linha:** entra na Etapa 4 como proposto, ou fica fora?

## 11. Ordem e dependências

```
Onda 0 (configurações, useNotify)
   ├── Onda A (filtros → busca → visões; Quick Add → modelos)
   ├── Onda B (sessões → pomodoro → foco; WIP; razão de troca; 2 minutos)
   │      └── Onda C (pontuação → Top do dia → blocos; risco)   ← blocos iniciam pomodoro
   └── Onda D (lembretes, inatividade, revisão)                  ← usa useNotify e configurações
```

A e B podem andar em paralelo depois da Onda 0; C depende de B só para "aceitar um bloco inicia o pomodoro"; D só depende da Onda 0.

## 12. Resumo dos itens

| #   | Item                            | Onda  | Esforço |
| --- | ------------------------------- | :---: | :-----: |
| 4   | Quick Add                       |   A   |    M    |
| 5   | Interpretar texto (regras e IA) |   A   |    G    |
| 6   | Modelos                         |   A   |    M    |
| 7   | Busca                           |   A   |    M    |
| 8   | Filtros e ordenação             |   A   |    P    |
| 9   | Visões salvas                   |   A   |    P    |
| 10  | Top tarefas do dia              |   C   |    M    |
| 11  | Tarefas em risco                |   C   |    M    |
| 12  | Limite de WIP                   |   B   |    P    |
| 13  | Pomodoro e sessões              |   B   |    G    |
| 14  | Modo foco                       |   B   |    P    |
| 15  | Notificações de prazo           |   D   |    M    |
| 16  | Inatividade                     |   D   |    P    |
| 17  | Revisão semanal                 |   D   |    M    |
| 18  | Móvel e desktop                 | todas |    —    |
| 19  | Razão de troca                  |   B   |    P    |
| 20  | Começar em 2 minutos            |   B   |    P    |
| 21  | Hoje minimalista                |   C   |    P    |
| 22  | Blocos de execução sugeridos    |   C   |    M    |

P = pequeno, M = médio, G = grande.

## 13. O que falta

- [ ] **Item 18 (celular):** conferir no aparelho (ou no modo celular do navegador) o que foi ajustado no código: prancha do mural, filtros do calendário, painéis em pergaminho, botão ⏳ e a tela de foco; teclado virtual com o Quick Add aberto.
- [x] **D-14, Plano do dia:** feito na `feat/phase5-day-plan` (aba Plano na agenda, endpoint, pontuação mais rica e alertas); falta o QA visual. O botão "Explicar com IA" e os pesos nas configurações também estão feitos.
- [x] **D-10, Modelos:** feito na `feat/phase5-templates-review` (modelos de hábito, salvar e usar no formulário da tarefa, gerenciar no Quick Add); falta o QA visual. Modelos de projeto seguem fora (a pergunta "por projeto ou compartilhados" continua aberta).
- [x] **D-16, Revisão semanal:** feita na `feat/phase5-templates-review` (retrospectiva da semana e metas e ritmo dos projetos); falta o QA visual. A hora de conclusão das tarefas vem de `statusUpdatedAt` (a tarefa não tem um campo próprio de conclusão).
- [x] Item 13: som de fim do pomodoro. Item 20: o sprint criar o passo no checklist. Item 21: alternância nas configurações. Pesos do plano ajustáveis nas configurações (prazo, prioridade, onda, dependências).
- [x] Quick Add, Etapa 4: IA propor passos, recorrência, várias tarefas numa linha.
- [ ] Verificar com a IA real (até 5 chamadas) e o cronômetro com a aba em segundo plano.
- [ ] Limpeza: feitos o `darkMode` no Backend, o `UiHourglass.vue` e as branches `feat/phase5-wave-*`; faltam as duplicatas no banco (com o Backend rodando) e a decisão sobre os alertas do `tar` no Dependabot.
