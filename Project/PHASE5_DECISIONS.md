# Decisões da Fase 5 (execução durante a noite)

> Cada decisão que o plano não resolvia foi tomada na opção mais simples e reversível. Revise de manhã.
> Formato: pergunta, o que foi escolhido (e o commit), alternativas, como reverter e o impacto se estiver errado.

## Decisões vindas do roteiro (já resolvidas antes da noite)

- **Busca:** só no cliente; sem endpoint no servidor.
- **Onde mora a busca:** campo no mural e atalho `/`. **Revisão semanal:** diálogo aberto por botão na sala de campanhas.
- **Modelos:** globais, com `projectId` opcional guardado.
- **Quick Add com IA:** etapas 1 a 3 (sem a etapa 4); modo automático; `quickAddAiMaxPerDay` padrão 30.
- **"Explicar com IA" do Top do dia:** adiado.
- **Visões salvas:** `savedViews` nas configurações do Backend (até 20, nome até 40).

## Decisões tomadas durante a execução

### D-01 · Onda A · A.0 — onde moram as funções de dia

- **Pergunta:** `calendarDays.ts` já tinha `dayKey`, `deadlineDay` etc.; o mural não deveria depender da sala do calendário.
- **Escolhi:** mover esses ajudantes para `composables/utils/dayKeys.ts` e reexportá-los de `calendarDays.ts` (nenhum import existente mudou); `taskDates.ts` fica em `composables/utils/`.
- **Alternativas:** `taskDates.ts` dentro de `features/calendar/` (acopla o mural ao calendário).
- **Como reverter:** devolver as funções ao `calendarDays.ts` e apagar o reexport.
- **Impacto se estiver errado:** só organização de pastas.

### D-02 · Onda A · A.0 — `isTaskLate` do mural

- **Pergunta:** o `isTaskLate` comparava instantes e marcava como atrasado, no próprio dia do prazo, quem tinha prazo em meia-noite UTC (formato da IA e das ondas).
- **Escolhi:** passar a usar `isOverdue` (dia local); isso **corrige** o comportamento (commit da A.0). Um mutante de arredondamento (`floor` no lugar de `round` em `daysUntilDue`) é equivalente no fuso do Brasil (sem horário de verão) e ficou sem teste.
- **Como reverter:** voltar a comparação de instantes em `cardAccents.ts`.
- **Impacto se estiver errado:** a adaga de "atrasada" aparece um dia antes ou depois em prazos de meia-noite UTC.

### D-03 · Onda A · item 8 — filtros no calendário e ordenação com arrastar

- **Pergunta:** o plano diz "mesma lógica na agenda do calendário". Os filtros novos são um estado compartilhado do mural; aplicá-los no calendário filtraria a agenda sem nenhum controle visível lá.
- **Escolhi:** os filtros e a ordenação valem **só no mural** (colunas do quadro e contador). O calendário não os usa por enquanto.
- **Alternativas:** painel de filtros também no calendário; ou compartilhar o estado e mostrar um aviso "filtrado" na agenda.
- **Como reverter / completar:** ler `useTaskFilterState()` em `useCalendar` e mostrar um indicador de filtro ativo.
- **Impacto se estiver errado:** a agenda mostra tudo mesmo com filtro ligado no mural.
- **Ordenação × arrastar:** com uma ordenação escolhida ela vale em todas as colunas; arrastar continua mudando só o status. Sem ordenação, vale a ordem de antes.

### D-04 · Onda A · item 8 — defeito da renderização preguiçosa do quadro (corrigido)

- **Achado:** `clampVisibleCounts` encolhia o contador de cartões visíveis até o tamanho da lista filtrada; ao limpar o filtro, só o observador de rolagem traria o resto de volta (no teste, o quadro ficava com 1 cartão de 3).
- **Escolhi:** o contador nunca cai abaixo do lote inicial (8). Coberto pelo teste "o quadro acompanha as mudanças do painel ao vivo".
- **Como reverter:** voltar `clamp` para `Math.min(count, max)`.

### D-05 · Onda A · item 7 — busca (pontuação, atalho e onde mora)

- **Pergunta:** como pontuar e onde abrir a busca.
- **Escolhi:** busca só no cliente (`composables/utils/search.ts`): ignora acento e caixa, exige todas as palavras (no nome ou na descrição), nome vale mais que descrição, concluídas valem menos, projetos um pouco mais; até 12 resultados. Abre com `/` (fora de campos de texto) ou Ctrl/Cmd+K, de qualquer sala (montada em `app.vue`), e por um botão "Buscar" no mural (plaquinha abaixo de "Filtros"). Escolher abre pelo endereço (`/tasks?taskId=` e `/projects?projectId=`), que as páginas já entendem.
- **Alternativas:** busca no servidor com índice de texto; campo de busca sempre visível no mural.
- **Como reverter:** tirar `<SearchPalette />` do `app.vue` e o botão do mural.
- **Impacto se estiver errado:** a ordem dos resultados pode precisar de ajuste fino; a posição do botão no mural (`top: 7.6cqh`) não foi vista na tela.
- **Nota:** o `+5` dos projetos em `search.ts` é um mutante equivalente (em empate o projeto já vem antes, por ser inserido primeiro).

### D-06 · Onda A · item 9 — visões salvas

- **Pergunta:** forma e lugar das visões.
- **Escolhi:** as três de fábrica (Hoje = vencem hoje; Esta semana = próximos 7 dias; Backlog = sem prazo e a fazer) ficam no cliente e não se alteram. As do usuário vão para `savedViews` nas configurações do Backend (lista inteira trocada a cada gravação; até 20; nome de 1 a 40 caracteres, sem repetir, sem ligar para a caixa; o servidor descarta o que não tiver o formato esperado). Interface no painel de filtros (selecionar, salvar, renomear, apagar com confirmação). Selecionar uma visão **troca** todos os filtros e a ordenação (não soma com o que estava ligado).
- **Alternativas:** guardar no `localStorage`; visões que somam aos filtros atuais.
- **Como reverter:** remover o grupo "Visões" do `FiltersPanel.vue`; o campo no Backend pode ficar.
- **Impacto se estiver errado:** o usuário pode esperar que a visão "some" aos filtros em vez de substituí-los. A aparência do grupo "Visões" no painel (que é estreito) não foi vista na tela.

### D-07 · Onda A · itens 4 e 5 (etapa 1) — o que o interpretador local entende

- **Pergunta:** convenções do `parseQuickAdd` onde a frase é ambígua.
- **Escolhi:** prioridade `!baixa`=1, `!media`=2, `!alta`=3, `!urgente`=4, ou `!1` a `!4`; esforço em pomodoros de 30 min (`2p`, `3 pomodoros`, `45min`, `1,5h`), no mínimo 1 e no máximo 12, e "às 15h" é horário (não esforço); dia da semana sozinho = o próximo (no próprio dia da semana de hoje, a semana que vem); "dia N" = o próximo dia N; `dd/mm` = neste ano, ou no próximo se já passou; só a primeira data da frase vale; `29/02` só é reconhecido se houver um ano bissexto neste ano ou no próximo; "segunda", "quarta" etc. seguidos de parte, vez, etapa, aula, lição, fase... são ordinais e não datas; `#projeto` por nome sem acento (nome completo, ou a primeira palavra se for única).
- **Fica para a IA:** "semana que vem", "fim de semana", "depois da prova", recorrência ("toda segunda"), nomes de projeto aproximados.
- **Alternativas:** `!alta`=4; "segunda" sempre significando a segunda desta semana.
- **Como reverter:** ajustar `PRIORITY_WORDS` e `findDate` em `quickAddParser.ts` (cada regra tem teste).
- **Impacto se estiver errado:** um prazo ou uma prioridade lida de forma diferente do que a pessoa quis (sempre aparece na prévia antes de criar).

### D-08 · Onda A · itens 4 e 5 (etapa 2) — IA do Quick Add no Backend

- **Pergunta:** como chamar o Gemini sem gastar crédito à toa e sem arriscar a tarefa.
- **Escolhi:** `POST /tasks/quick-add/parse` devolve sempre HTTP 200: `{ available: true, draft, confidence, reasons, cached }` ou `{ available: false, reason }` (`daily-limit`, `credits`, `rate-limit`, `ai-error`), e o cliente segue com as regras locais. Modelo padrão do executor (o gratuito `gemma-4-31b-it`), modo JSON, ≈400 tokens, temperatura 0,1. **Nunca repete nem contorna** erro de crédito (402). Limite diário por usuário em memória do servidor (`quickAddAiMaxPerDay`, padrão 30, faixa 0 a 500; **0 desliga a IA**), contado pelo dia local que o cliente manda; cache de 24 h por usuário, dia, texto e lista de projetos (até 200 entradas). A saída da IA é tratada como dado não confiável: só campos conhecidos, números inteiros na faixa, data válida e **não anterior a hoje**, projeto só se estiver na lista enviada (aceita o nome também). A IA devolve um rascunho; **nada é criado no servidor**.
- **Alternativas:** guardar o contador no banco (sobrevive a reinício do servidor); aceitar prazos passados; modelo mais forte.
- **Como reverter:** retirar `QuickAddController` do `TasksModule` e o `QuickAddAiService` do `AiTasksModule`.
- **Impacto se estiver errado:** o contador diário zera quando o servidor reinicia (o limite vale por processo); nenhuma chamada real ao Gemini foi feita nesta noite (os testes simulam o executor), então o **prompt nunca foi visto em resposta real**: testar com poucas frases na manhã.

### D-09 · Onda A · itens 4 e 5 (etapa 3) — interface do Quick Add

- **Pergunta:** o plano pedia "campo de uma linha no mural e no cartão rápido do calendário" e um atalho global.
- **Escolhi:** **um diálogo global** (`QuickAddDialog`, montado no `app.vue`), aberto pela tecla **N** de qualquer sala (fora de campos de texto) e por um botão "✒️ Rápida" no mural (desktop e prancha mobile). O calendário não tem botão próprio, só o atalho. Dentro: o campo com a prévia das regras (etiquetas do que foi reconhecido), Enter cria, **Ctrl+Enter ou ✨ pedem a IA**, e o rascunho da IA vem num formulário editável com os campos preenchidos pela IA com filete dourado. Sem IA, o aviso "… usei as regras". **Modo automático**: a IA só é chamada ao dar Enter quando a frase tem algo que as regras não entendem ("semana que vem", "toda segunda", "depois da prova", "até o dia 20", `#projeto` não achado) ou tem 6 palavras ou mais sem nada reconhecido; frases simples criam direto com as regras. A tarefa rápida cai no projeto filtrado no mural quando a frase não cita um. Controle do limite diário na tela de configurações (0 a 100; 0 desliga a IA).
- **Alternativas:** campo fixo dentro do mural e do calendário (exige mexer no layout das cenas, que eu não consigo ver à noite).
- **Como reverter:** remover `<QuickAddDialog />` do `app.vue` e o botão do `TasksMural.vue`.
- **Impacto se estiver errado:** o botão do mural (`top: 13.2cqh`, logo abaixo de "Buscar") pode ficar sobreposto a algo na cena; **não foi visto na tela**. A tecla N pode conflitar com algum atalho que eu não conheça.

### D-10 · Onda A · item 6 — modelos

- **Pergunta:** onde o usuário salva e usa modelos, e de que tipo.
- **Escolhi:** modelos **globais de tarefa** (`kind: 'task'`; o Backend aceita também hábito e projeto, mas a interface não os usa). Backend: módulo próprio (`/templates/:userId`: listar, criar, renomear, apagar; até 50 por usuário; nome de 1 a 60 caracteres, único sem ligar para a caixa; só os campos conhecidos, em faixa). Frontend: dentro do diálogo do Quick Add, "Usar um modelo…" abre o rascunho com os campos dele (o que foi digitado vale mais) e, no rascunho, "Salvar como modelo". O modelo guarda nome, prioridade, dificuldade, pomodoros, projeto e checklist, **sem o prazo**.
- **Não feito:** botão "Salvar como modelo" no `TaskForm`, tela para renomear (o Backend já renomeia) e apagar modelos, modelos de hábito e de projeto.
- **Como reverter:** remover o bloco de modelos do `QuickAddDialog.vue`; o módulo do Backend pode ficar.
- **Impacto se estiver errado:** quem quiser apagar um modelo ainda não tem botão (só pela API).

### D-11 · Onda B · item 12 — limite de WIP

- **Pergunta:** o que conta como "em andamento", se hábito entra e como avisar.
- **Escolhi:** conta cada tarefa em "Em Andamento" (revisão inclusive), **sem hábitos e sem concluídas**. Aviso **suave**: ao mover para Em Andamento uma tarefa que não está lá, se já há `wipLimit` ou mais, pergunta (pergaminho de confirmação) com "Mover mesmo assim" / "Deixar onde está". Hábitos nunca perguntam. Contador da coluna vira "2/3" com limite ligado (e ganha a classe `is-over` quando excede); limite 0 desliga tudo. Controle na tela de configurações (0 a 10). Só o arrastar pergunta (é o único jeito de mover de coluna no quadro).
- **Não feito:** o alerta "ao iniciar um pomodoro numa tarefa fora de Em Andamento" do plano ficou para o item 13.
- **Como reverter:** retirar `getWipLimit` do `useKanbanDrag` na `KanbanBoard.vue`.
- **Impacto se estiver errado:** quem arrasta várias tarefas seguidas recebe uma pergunta por arrasto.

### D-12 · Onda B · itens 13, 19 e 20 — pomodoro, troca de tarefa e sprint de 2 minutos

- **Pergunta:** como medir o tempo, onde guardar e como não perder sessões.
- **Escolhi:** o tempo vem **do relógio** (`Date.now`), nunca de contagem de ticks: a aba em segundo plano e o computador dormindo não desviam a conta. A máquina de estados é pura (`pomodoroMachine.ts`); `usePomodoro` guarda o estado no `localStorage` (recarregar continua a sessão, e uma sessão que acabou com a página fechada é completada ao abrir). Ciclo: foco, pausa curta, pausa longa a cada 4 focos completos; um foco completo já começa a pausa. Cada sessão encerrada vai ao servidor (`/pomodoro/sessions/:userId`); se o servidor falhar, **fica numa fila guardada e é reenviada** (ao abrir e a cada nova sessão). Só o foco completo soma um pomodoro à tarefa (`increment-pomodoro`). Trocar a tarefa no meio de um foco encerra a atual como **não completa com a razão** (urgência real, bloqueio, energia caiu, interrupção externa) e começa outra. O sprint de 2 minutos é uma sessão própria (`kind: 'sprint'`), não conta como pomodoro.
- **Não feito:** o sprint **não cria o passo de ≤2 min no checklist** da tarefa (o plano pedia); ele só cronometra 2:00 na tarefa. Também não toca som ao terminar (usa a notificação).
- **Como reverter:** remover o `PomodoroWidget` do `app.vue`; o Backend de sessões pode ficar.
- **Impacto se estiver errado:** o contador diário de pomodoros de uma tarefa pode divergir se o `increment-pomodoro` falhar (a sessão fica registrada, mas o contador não sobe).

### D-13 · Onda B · itens 13 e 14 — painel do pomodoro e modo foco

- **Pergunta:** onde mora o cronômetro (o plano pedia "seleção da tarefa ativa no cartão em Em Andamento" e a ampulheta) e como é o modo foco.
- **Escolhi:** um **painel flutuante global** (`PomodoroWidget`, montado no `app.vue`, canto inferior esquerdo, botão "⏳ Foco" que mostra a contagem quando roda) com seleção da tarefa (as em andamento primeiro), Iniciar foco, "Começar em 2 minutos", Pausar/Retomar, Parar/Pular pausa, troca de tarefa com razão e "Modo foco". O modo foco é **uma tela escura por cima de tudo** (só o tipo da sessão, o relógio, a tarefa e uma barra de progresso); a navegação entre salas some e **Esc** sai; ele sai sozinho quando a sessão acaba. A contagem regressiva vai no título da aba. Aviso em pergaminho ao iniciar numa missão que não está em Em Andamento (era o alerta que faltava do item 12).
- **Não feito:** a ampulheta como cronômetro (reaproveitar `UiHourglass`/areia), o botão no cartão do quadro, o som de fim (usa a notificação do navegador, ou o aviso do app) e o estado em `uiGuild.ts` (o modo foco usa um estado próprio, `useFocusMode`).
- **Como reverter:** remover `<PomodoroWidget />` do `app.vue`.
- **Impacto se estiver errado:** o botão flutuante (`left: 14px; bottom: 14px`) pode ficar sobre algo nas cenas; **não foi visto na tela**.

### D-14 · Onda C · itens 10, 11, 21 e 22 — plano do dia no cliente

- **Pergunta:** o plano pedia um endpoint `GET /tasks/day-plan` e alertas em `/alerts`; vale mexer no Backend?
- **Escolhi:** tudo como **funções puras no Frontend** (`dayPlan.ts`), porque o store já tem todas as tarefas e a conta é por dia local (que o cliente conhece). Pesos num objeto só (`PLAN_WEIGHTS`): atrasada 100 + 5 por dia (teto 30), vence hoje 80, amanhã 50, em até 3 dias 30, em até 7 dias 15, +12 por nível de prioridade, +20 em andamento, +8 se faltam até 2 pomodoros. O Top do dia só inclui quem tem **prazo em até 7 dias (ou atrasada) ou já está em andamento**. Em risco: atrasadas, ou que vencem hoje ou amanhã e **ainda não começaram**; o dia sugerido para replanejar é o primeiro, a partir de hoje (ou do dia seguinte ao prazo), em que a tarefa cabe na capacidade diária (padrão 240 min = 8 pomodoros, 30 min cada); "Replanejar" grava o prazo novo. Blocos: até 3 tarefas do Top, na ordem, enchendo a capacidade em pomodoros restantes. Interface: diálogo global (tecla H, botão "Hoje" no mural). Não usa IA.
- **Não feito:** endpoint no Backend, alertas de risco em `/alerts`, "Explicar com IA", e a alternância do "hoje minimalista" nas configurações.
- **Como reverter:** remover `<DayPlanDialog />` do `app.vue` e o botão do mural.
- **Impacto se estiver errado:** os pesos podem pedir ajuste fino na prática (estão em `PLAN_WEIGHTS` e têm testes de tabela); o botão "Hoje" do mural (`top: 18.8cqh`) **não foi visto na tela** e pode ficar sobreposto.

### D-15 · Onda D · itens 15 e 16 — lembretes de prazo e de inatividade

- **Pergunta:** como lembrar do prazo sem hora e quando considerar a pessoa "parada".
- **Escolhi:** lembrete de prazo **por dia**: a partir de `deadlineReminderHour` (padrão 9h), no dia do prazo ou, com `deadlineReminderLeadDays` = 1, na véspera; **uma vez por tarefa e prazo** (registro no `localStorage`, que vira o dia sozinho); só tarefas abertas; respeita "Silenciar" e `notifyDeadline`; notificação do navegador quando há permissão, senão aviso em pergaminho. Inatividade: sem toque no mouse, teclado, rolagem ou tela por `idleMinutes` (padrão 30, 5 a 120), com **uma missão em andamento** e **nenhum pomodoro rodando**, e só `notifyIdle` ligado (padrão **desligado**, por ser intrusivo); avisa uma vez por período parado. Tudo roda com o app aberto (`ReminderHost`, conferindo a cada minuto) e os controles ficam na tela de configurações, com o botão de permissão do navegador.
- **Não feito:** lembretes com o app fechado (exigiria push e service worker, fora do combinado); o `notificationTimeBeforeDueMinutes` antigo continua sem efeito (a tarefa não tem horário).
- **Como reverter:** remover `<ReminderHost />` do `app.vue`.
- **Impacto se estiver errado:** quem deixa o app aberto o dia todo recebe o aviso do prazo uma vez, na primeira conferência depois da hora; sem permissão do navegador, o aviso é o pergaminho no canto da tela.

### D-16 · Onda D · item 17 — revisão semanal

- **Pergunta:** onde mora a revisão e o que ela cobre (o plano deixou em aberto).
- **Escolhi:** um **diálogo global** (tecla **R**, ou o botão "Revisão semanal" no Plano do dia). Três passos: (1) atrasadas, com "Replanejar para dd/mm" (primeiro dia com capacidade, a partir de hoje); (2) sem prazo, com "Datar para dd/mm" (a partir de amanhã; até 15, o resto vira "e mais N"); (3) prévia da próxima semana (vence de amanhã a 7 dias). "Concluir revisão" grava `lastWeeklyReviewAt` nas configurações. Depois de 7 dias da última (ou nunca), o app lembra **uma vez por dia** (notificação ou aviso do app), respeitando "Silenciar".
- **Não feito:** o passo "em andamento parado" (o app não guarda há quanto tempo a tarefa está parada) e "encerrar pendências" (só replanejar).
- **Como reverter:** remover `<WeeklyReviewDialog />` do `app.vue` e o botão do `DayPlanDialog`.
- **Impacto se estiver errado:** a tecla R pode conflitar com algum atalho que eu não conheça (Ctrl+R e Cmd+R não são tocados).

## Revisão da D-03 (calendário com filtros próprios)

O calendário ganhou filtros de projeto, status, prioridade e dificuldade, independentes dos do mural
(`features/calendar/composables/useCalendarFilters.ts`). O projeto escolhido limita também os prazos de projeto e
as ondas. A versão de celular (`CalendarMobile`) ainda não tem o controle.
