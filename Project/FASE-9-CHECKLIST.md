# Fase 9: checklist de implementação

Rotina invisível, âncoras e desligamento (anti-tábula rasa). Requisitos completos em `REQUISITOS.md` (seção Fase 9,
31 itens). Marque `[x]` ao concluir. Regras que valem para tudo: nada de chamada ao Gemini nem ao Atlas nos testes,
commits com assunto em minúsculas, `git add` com caminhos explícitos.

Legenda: ✅ feito · ⬜ a fazer · ⛔ bloqueado

Plano fechado em 09/12/2026, por entrevista (Q1 a Q34). Nenhuma decisão em aberto.

## Decisões

### Dados e planejamento

- [x] **Rotina Invisível = entidade própria** (`RoutineBlock`, repetição semanal e exceções no formato do `recurringRule`),
      não tarefa recorrente: sono e almoço não geram XP, instâncias nem lixo nas listas. Só os Upkeeps são tarefas (Q2)
- [x] **Orçamento só em horas.** O bloco da rotina ganha um campo opcional de custo de energia, gravado sem efeito até a
      Fase 14 (Q3)
- [x] **A rotina alimenta o planejamento da Fase 8:** a capacidade passa a ser calculada por dia (capacidade menos
      rotina) e alimenta o `day-plan` e a carga semanal do WBS, no lugar do `dailyCapacityMinutes` único (Q4)
- [x] **Modelos prontos de rotina no primeiro uso** ("Estudante", "Trabalho em horário comercial", "Em branco"), todos
      editáveis. Importar de calendário externo fica fora desta fase (Q9)
- [x] **Missão "profunda":** Quest com dificuldade 3 ou mais, ou 3 ou mais pomodoros planejados (90 min). Upkeep nunca é
      profundo. Limite configurável (Q29)
- [x] **Quest e Upkeep:** campo `kind` com padrão "Quest" em todas as tarefas existentes (nada é reclassificado sozinho,
      nem hábitos recorrentes). Upkeep nasce por chave mais pilar no formulário, e pelos modelos de rotina. Upkeep não dá
      XP nem moedas: a recompensa é a gema do pilar, a Durabilidade e a penalidade evitada (Q30)

### O dia (alocação)

- [x] **Alocar = atribuir a uma janela livre, com ordem sugerida**, não a um horário exato. Horário exato só nas âncoras,
      na rotina e no Bloco Maker iniciado (Q11)
- [x] **Proposta automática por regras, sem IA**, estendendo o `buildDayPlan`: profundas nas janelas mais longas,
      curtas e administrativas nas pequenas, ordem pela pontuação atual. Ajuste manual por arrastar vale só para o dia (Q12)
- [x] **Janela com menos de 30 min** só aceita missões curtas ("Manager"), nunca Bloco Maker. **20% do tempo livre fica
      sem missão** como folga. Ambos configuráveis (Q13)
- [x] **O dia vai de acordar a dormir** (fim do bloco de sono ao início do seguinte). O fechamento de dia do jogo (HP,
      ciclos) continua em meia-noite local, sem mexer em `game-days.util.ts` (Q14)
- [x] **Overcommit sem bloqueio:** três estados (até 80% folgado, 80 a 100% apertado, acima de 100% estourou) e oferta
      de mover o excedente para amanhã (Q15)

### Tela `/day` (Gabinete do Estrategista)

- [x] **Tela própria com arte nova**, no lugar de espremer o plano na aba do calendário. A aba do calendário vira um
      resumo curto com botão "Abrir o dia". A tecla H abre o `/day` (Q16)
- [x] **Mapeamento arte → interface** (Q25):
  - pergaminho central: linha do tempo do dia
  - folha pregada à direita: orçamento (horas livres, planejadas, folga) e estado folgado/apertado/estourou
  - placa de título: data, com setas para o dia anterior e o seguinte
  - três medalhões de latão: pilares Sono, Alimentação e Ordem, com gema que se enche
  - armadura no suporte: Durabilidade total (amassada, aviso "avariada" abaixo de 40)
  - faixa da mesa: botões "Distribuir dia", "Iniciar bloco", "Encerrar o dia"
  - nada brilha nem muda o cursor sem ter clique de verdade
- [x] **Linha do tempo horizontal** (acordar a dormir): faixa de cima com rotina e âncoras (fixas), faixa de baixo com
      janelas livres e missões alocadas, largura proporcional à duração. No celular vira lista vertical de janelas (Q26)
- [x] **Alocação por bandeja:** fichas das missões sugeridas sobre a mesa, arrastadas para a janela. "Distribuir dia"
      aplica a proposta automática. Quest = espada, Upkeep = martelo, e a ficha do Upkeep mostra a gema do pilar (Q27)
- [x] **Engrenagens 3D à esquerda = editor da Rotina Invisível** (item 29): clicar abre a rotina; ponteiros da
      engrenagem grande mostram a hora real, pêndulo balança. Feito em WebGL próprio, como a esfera armilar (Q28)

### Âncoras e Combo

- [x] **Âncora concluída por toque manual** ("Almocei", "Cheguei") na linha da âncora. Passou do horário sem toque:
      "não registrada", as tarefas ancoradas ficam disponíveis e sem bônus (item 10). Qualquer bloco da rotina pode ser
      âncora; padrão: refeições, "chegar em casa", "pós-aula" (Q5)
- [x] **Combo X2:** `RewardModifier` que dobra XP e moedas (não o loot) da tarefa ancorada concluída em até 30 min da
      âncora (configurável), uma vez por tarefa por dia, máximo 3 por pilha. Com Durabilidade baixa, bônus e corte
      se compõem em sequência (×2 depois ×0,5 = ×1) (Q6)
- [x] **Âncora alternativa:** contexto (local, horário, energia) é só metadado. Âncora "não registrada" sugere a próxima
      do dia como substituta, e você confirma; nada é movido sozinho (Q33)
- [x] **Primeira Quest pós-âncora:** a de maior pontuação do `day-plan` que caiba na janela seguinte; "trocar" mostra a
      próxima da lista (Q33)

### Durabilidade

- [x] **Três pilares** (Sono, Alimentação, Ordem), cada um de 0 a 100; Durabilidade = média; cada Upkeep marca o pilar
      que restaura (Q17)
- [x] **Cada pilar = média dos sinais diários dos últimos 7 dias.** Dia sem dado não conta, então esquecer de registrar
      não derruba nada. Início em 70 até haver 3 dias de dados (Q18)
- [x] **Sinais com origem gravada** (`manual`, `upkeep`, `health`), para a Fase 17 (biometria no celular) só acrescentar `health` ao Sono (Q21): - Sono: toque matinal (bem 85, mais ou menos 60, mal 30) - Alimentação: confirmar a âncora da refeição ("comi" 100, "pulei" 30) - Ordem: Upkeep concluído do pilar vale 80 no dia
- [x] **Upkeep é sinal diário, não bônus somado:** vale o maior do dia, então repetir não infla, sem teto extra (Q22)
- [x] **Penalidade única:** o pipeline de `RewardModifier` aplica só a pior penalidade, com piso total de ×0,5, para a
      Fase 14 (Rested XP) não dobrar a punição (Q23)
- [x] **Abaixo de 40:** −50% de XP só em missões profundas (nunca em Upkeep nem em moedas), aviso claro e bypass por dia.
      Dívida de manutenção após 3 dias seguidos abaixo de 40 **com dados reais**: 2 a 3 Upkeeps mínimos sugeridos. Sem
      dados, só um lembrete "sem dados há 3 dias" (Q19, Q24)
- [x] **Interruptor próprio**, separado do HP, desligado por padrão, com perdão do passado ao ligar (Q20)

### Bloco Maker e ritual

- [x] **Bloco Maker sobre o pomodoro:** novo `kind: 'maker'` (60, 90 ou 120 min), ligado a 1 tarefa, reaproveitando o
      `switchReason` para a confirmação de troca; campos de debrief (progresso, próximo passo, impedimento) e registro
      de interrupção. Nenhuma tabela nova de sessão (Q8)
- [x] **Aquecimento** de 60 s (intenção e "primeiro toque", pulável) e **esfriamento** de 45 s (próximo passo,
      descarregar intrusões). Interrupção por botão manual com motivo, que sugere 25 min de cooldown sem forçar.
      **Kit:** a Quest profunda tem lista opcional de equipamento; se incompleta, sugere preparar, sem bloquear (Q31)
- [x] **Ritual "Encerrar o dia"** é o painel final do `/day`. "Taverna" fica só para a loja (`/shop`); o `REQUISITOS.md`
      foi ajustado (Q1)
- [x] **Gatilho com o app aberto:** horário configurável (padrão 22:00) ou toque na âncora "Chegar em casa", usando o
      `browserNotify`. Sem punição se ninguém abrir; na manhã seguinte, versão rápida ("ontem ficou aberto"). Push com o
      app fechado fica para a Fase 10 (Q10)
- [x] **Conteúdo:** pergunta do "Eu de amanhã" e até 3 itens preparados, que viram tarefas ancoradas na primeira âncora
      do dia seguinte. Cada pendência vai para um de quatro destinos: ancorar amanhã, guardar (parking lot, sem
      notificação), arquivar, quebrar em micro-passos. **Sem escolha, o padrão é guardar.** O guardado volta na revisão
      semanal e nunca gera aviso antes da próxima janela planejada (Q32)

### Escopo

- [x] Energia, biometria e push de servidor ficam fora (Fases 14 e 10). Interrupções são manuais, com ponto de integração
      com o Guardião do OS (Fase 13) deixado pronto
- [x] **Ordem das fatias** (Q34): 1 rotina e orçamento, 2 âncoras e Combo, 3 tela `/day`, 4 Durabilidade, 5 Bloco Maker,
      6 ritual, 7 engrenagens 3D

## O que já existe e será reaproveitado

- Recorrência da tarefa: `recurringRule` (`frequency`, `interval`, `daysOfWeek`, `exceptions`) em
  `tasks/interfaces/task-contexts.interface.ts`
- Capacidade do dia: `dailyCapacityMinutes` em `settings` (padrão 240) e `day-plan.service.ts`
- Alocação: `buildDayPlan`, `suggestBlocks` e os pesos de `DAY_PLAN_WEIGHTS` em `day-plan.util.ts`
- Gamificação: catálogo de eventos (`shared/events/catalog.ts`), `RewardModifier` (`gamification/rules/reward-modifiers.ts`),
  acerto sob demanda do `hp.service.ts` como modelo da Durabilidade
- Pomodoro: `kind: 'sprint'` e `switchReason` em `pomodoro-session.schema.ts`
- Frontend: `DayPlanDialog`, `AgendaPlan`, `useDailyMissions`, `useDayPlan`, `browserNotify.ts`, `weeklyReview.ts`
- Esfera armilar 3D (`useArmillary.ts`, `CalendarSphere.vue`) como molde das engrenagens

## Arte (pré-requisito da tela `/day`)

- [x] Fundo do Gabinete gerado (Gemini), engrenagens e pêndulo da esquerda removidos da pintura, upscale 5440×3060
      (`art-source/scenes/day-expandido.jpg`, fora do Git)
- [x] `scripts/day-scene/build_day.py` gera `public/imagens/Day-expandido.webp` (3840 px)
- [x] Cor medida contra as outras salas por material (pergaminho e pedra ainda um pouco pálidos/amarelados, aceitável)
- [x] Medir os retângulos da interface sobre a arte (pergaminho central, folha lateral, placa, medalhões, faixa da
      mesa, região das engrenagens: x 0 a 0,14 e y 0,10 a 0,64) e definir `DAY_RECTS`
- [x] Testar o enquadramento em 1920×940, 1440×900 e 2560×1080

## Fatia 1: Rotina Invisível, orçamento e Quest/Upkeep (itens 1 a 5, 29)

- [x] Schema `RoutineBlock` (tipo, dias da semana, início, duração, exceções por dia, `isAnchor`, `energyCost` opcional)
- [x] CRUD da rotina (`/routine/:userId`), exceções por dia e modelos prontos (Estudante, Trabalho, Em branco) (Q9)
- [x] Capacidade do dia = tempo livre menos 20% de folga, por dia (acordar a dormir), com o sono atravessando a meia-noite
      (`routine.util.ts`, funções puras)
- [x] `day-plan` usa a capacidade da rotina (a rotina vence o pedido; `capacitySource` diz de onde veio) (Q4)
- [x] Horas por semana do agente (Fase 8): a pergunta passa a sugerir o que a rotina deixa livre na semana (Q4)
- [x] Campo `kind` (`quest` | `upkeep`) e `pillar` na tarefa; padrão `quest`; tarefa antiga vale Quest; Upkeep sem pilar
      fica com a Ordem (Q30)
- [x] Upkeep sem XP e sem moedas (item 5)
- [x] Estados de overcommit (folgado, apertado, estourou) no orçamento do dia, com o excedente em minutos (Q15)
- [x] Testes: rotina com exceção, sono atravessando a meia-noite, cochilo, janelas, overcommit, orçamento com dia vazio,
      `kind` padrão, capacidade no `day-plan`, Upkeep sem recompensa, sugestão de horas
- [x] Frontend desta fatia: nenhuma tela (a Rotina entra na tela `/day`, fatia 3; o formulário da tarefa ganha a chave
      Upkeep e o pilar na fatia 4)

## Fatia 2: Âncoras e Combo X2 (itens 6 a 11, 25, 28)

- [x] Âncora derivada de bloco da rotina (`isAnchor`) ou manual, com contexto como metadado
- [x] Toque manual de conclusão; "não registrada" ao passar do horário (Q5)
- [x] Tarefa ancorada: bloqueada até a âncora, "pronta" depois; pilha de até 3 por âncora (itens 7, 8, 11)
- [x] `RewardModifier` do Combo X2 (XP e moedas, 30 min, uma vez por tarefa por dia) (Q6)
- [x] Perder a janela não bloqueia nem pune (item 10)
- [x] Âncora substituta sugerida quando a original fica "não registrada" (Q33)
- [x] Primeira Quest pós-âncora, com "trocar" (item 28)
- [x] Evento de domínio `anchor.completed` no catálogo, com ouvinte (`GameEventsListener.onAnchorCompleted` registra sinal de Alimentação na Durabilidade)
- [x] Testes: janela, uma vez por dia, composição com a penalidade, âncora não registrada

## Fatia 3: Tela `/day` (itens 2 e 3 e alocação das missões)

- [x] Rota `/day`, tecla H, entrada na navegação de salas (`useRoomNav`, Alt+6) e botão "Abrir o dia" na aba do calendário
- [x] `DAY_RECTS` e cena com `Day-expandido.webp`, no molde de `useCalendarScene`/`useShopScene`
- [x] Linha do tempo horizontal: faixa fixa (rotina e âncoras) e faixa de janelas livres com missões alocadas
- [x] Alocação automática por regras (Q12) com janela mínima de 30 min e folga de 20% (Q13)
- [x] Bandeja de fichas e arrastar para a janela; "Distribuir dia" (Q27)
- [x] Folha de orçamento com os três estados (Q25)
- [x] Setas da placa de título (dia anterior e seguinte)
- [x] Visão vertical de janelas no celular
- [x] Aba do calendário vira resumo curto (substitui o plano lateral)
- [x] Testes de unidade (alocação) e de componente
- [x] Verificação visual em 2560×1080 (feita depois, junto com 1366×650, 1024×768 e 390×844)
- Fora desta fatia, por dependerem de outras: botão "Encerrar o dia" (Fatia 6) e edição da rotina nas engrenagens 3D (Fatia 7). Até lá a rotina é cadastrada pela API (`/routine`). Botão "Iniciar bloco" (Fatia 5) e medalhões/armadura da Durabilidade (Fatia 4) já conectados no `/day`.
- Verificado no navegador em 1920×940 e 1440×900 (com dados reais) e em celular (390×844).

## Fatia 4: Durabilidade (itens 21 a 24, 27)

- [x] Schema de sinais diários por pilar (`pillar`, `day`, `value`, `source`)
- [x] Cálculo: média de 7 dias, dia sem dado fora da conta, início em 70 até 3 dias de dados (Q18)
- [x] Toque matinal de sono; sinal de Alimentação pela âncora da refeição; sinal de Ordem pelo Upkeep (Q21, Q22)
- [x] `RewardModifier` de penalidade abaixo de 40 (−50% de XP em profundas) com bypass diário (Q19)
- [x] Piso único de penalidade no pipeline (só a pior vale, total ≥ ×0,5) (Q23)
- [x] Dívida de manutenção após 3 dias abaixo de 40 com dados reais; lembrete sem dados (Q24)
- [x] Interruptor próprio, desligado por padrão, com perdão do passado (Q20)
- [x] Medalhões com gema, armadura reagindo à Durabilidade e linguagem de base building (item 24)
- [x] Testes: média móvel, dia sem dado, limiar, bypass, composição com Combo, interruptor

## Fatia 5: Bloco Maker, aquecimento, esfriamento e kit (itens 12 a 16, 30, 31)

- [x] `kind: 'maker'` no pomodoro (60, 90, 120 min), ligado a 1 tarefa
- [x] Confirmação ao trocar de tarefa, reaproveitando `switchReason`
- [x] Interrupção manual com motivo e cooldown sugerido de 25 min; ponto de integração com a Fase 13 pronto
- [x] Distinção visual entre Bloco Maker (deep work) e janela "Manager" _(selo no Pomodoro e contrato `makerMode.windowMode` prontos para a linha do tempo na Fatia 3)_
- [x] Aquecimento de 60 s e esfriamento de 45 s (progresso, próximo passo, impedimento, intrusões)
- [x] Kit de equipamento na Quest profunda, com sugestão sem bloqueio
- [x] Testes

## Fatia 6: Ritual "Encerrar o dia" (itens 17 a 20, 26)

- [x] Gatilho por horário (padrão 22:00) ou pela âncora "Chegar em casa", com o app aberto, via `browserNotify`
- [x] Painel final do `/day`: pergunta do "Eu de amanhã" e até 3 itens preparados, ancorados no dia seguinte
- [x] Destino das pendências (ancorar, guardar, arquivar, quebrar em micro-passos); padrão guardar
- [x] Parking lot sem notificação; volta na revisão semanal
- [x] Sem punição se não abrir; versão rápida na manhã seguinte
- [x] Testes
- Decisões: quebrar = micro-passos viram checklist da tarefa e ela é guardada; arquivar usa `shelf: 'archived'`; guardado fica fora do plano do dia e dos lembretes e aparece no passo "Estante" da revisão semanal; configurações `shutdownHour` (padrão 22) e `notifyShutdown`; "Limpar" da timeline foi para a faixa do pergaminho.
- Verificado no navegador (1920×940 e celular 390×844): painel, chips cortando com reticências, micro-passos do "Quebrar".

## Fatia 7: Engrenagens 3D (acabamento)

- [x] Geometria das engrenagens e do pêndulo em px da arte (molde: `useArmillary.ts`), medidas da pintura original
- [x] Componente WebGL (molde: `CalendarSphere.vue`), alinhado à região x 0 a 0,14 e y 0,10 a 0,64
- [x] Ponteiros com a hora real, rodas girando devagar, pêndulo balançando; sem WebGL, a parede fica lisa
- [x] Clique abre o editor da Rotina Invisível; cursor e realce só por causa desse clique
- Feito: três rodas encaixadas (24, 10 e 8 dentes, mesmo módulo; fase calculada para os dentes caberem nos vãos), ponteiros com a hora local, pêndulo de 2 s, rodas aceleram com o mouse em cima. Editor da Rotina (blocos, dias, âncora, pular um dia, modelos) em `RoutineEditor.vue`; também abre pelo aviso "Sem rotina" e pelo botão "Rotina" do celular.
- Verificado no navegador em 1920×940. Testes: `day-gears.spec.ts` (encaixe, limites da parede, hora, pêndulo), `routine-editor.spec.ts`.

## Fechamento

- [x] Atualizar `REQUISITOS.md` (31/31 completos)
- [x] ADR da fase em `Project/adr/` (ADR-016)
- [x] Testes completos do Backend (2116) e do Frontend (1680), `vue-tsc`, lint sem erros e build
- [x] Verificação visual em 2560×1080 (o topo da placa da data era cortado: corrigido no enquadramento)

### Telas que faltavam no fechamento

- [x] Itens 7, 8 e 11: painel por âncora para prender e soltar tarefas (máximo 3), cadeado com "Disponível após X" e
      estado "pronta"; a ficha bloqueada não entra em janela antes da âncora
- [x] Item 28: "Primeira Quest" no painel quando a âncora acontece, com "Começar agora" e "Trocar"
- [x] Itens 25 e 31: já tinham tela (a lista anterior estava errada): a linha do tempo mostra a âncora substituta e o
      kit é cadastrado no formulário da Quest profunda
- [x] Celular: o orçamento ocupava a tela inteira e escondia as âncoras; os botões flutuantes cobriam o aviso de
      ontem
