# Fase 10: checklist de implementação

Narrativa e Motor RPG (SRS). Requisitos completos em `REQUISITOS.md` (seção Fase 10, 54 itens) e pipeline de arte
em `FASE-10-PIPELINE-ARTE.md` (itens 43 a 54). Marque `[x]` ao concluir. Regras que valem para tudo: nada de chamada ao
Gemini nem ao Atlas nos testes, commits com assunto em minúsculas, `git add` com caminhos explícitos.

Legenda: ✅ feito · ⬜ a fazer · ⛔ bloqueado

Plano fechado em 09/12/2026, por entrevista (`Q1` a `Q17`). Nenhuma decisão em aberto.

## Decisões

### Escopo e pipeline de arte

- [x] **Todos os 54 itens entram no plano fatiado em código** (Q1). Na seção 6 (arte, itens 43 a 54), o código entrega
      os scripts reproduzíveis (`scripts/action-sprites/`: render em lote no Blender com câmera 3/4 lateral +
      empacotador WebP/`manifest.json` + `.gitignore` bloqueando FBX crus do Mixamo), o `ActionSpritePlayer` 2D, tabelas
      de estados do Herói e de Goblin/Slime, aba de prova no `/hero-lab` com sprites sintéticos e fallback automático
      para o retrato/`HeroAvatar` atual (item 54), enquanto a modelagem Blender/Mixamo roda em paralelo no desktop
      (Q16).

### Fila assíncrona e Gerador de Masmorras (itens 1 a 6, 26, 28, 36, 42)

- [x] **Fila persistida em Mongo + worker em processo** (`rpg_generation_jobs`, padrão `P-01` igual ao
      `AgentRunStore`): `status` (`queued | running | succeeded | failed`), retries com backoff exponencial,
      `idempotencyKey = taskId + generationVersion`, replay determinístico e retomada no `onApplicationBootstrap`, sem
      exigir Redis ligado (Q2).
- [x] **Proteção de cota do Gemini:** só Quests entram (Upkeeps nunca geram entidade RPG). `POST /tasks` unitário
      enfileira geração via IA até um teto diário configurável (`rpgAiMaxPerDay`); tarefas criadas em lote (WBS), com
      IA desligada ou acima do teto usam **geração procedural determinística local** (semente `taskId` + versão) e
      oferecem botão para conjurar/reescrever com IA sob demanda. Toda saída de IA passa pelo `PromptRegistry` + Zod
      (`generationVersion`, `rawResponse`, `validatedEntity`). Enquanto o job roda, a UI exibe _"Mago conjurando o
      portal"_ e atualiza via `trackChanges`/`LiveUpdates` (Q3).
- [x] **Hierarquia estruturada e título medieval:** coleção/entidade RPG própria (`rpg_entities` e `realmLore`
      estruturado por Projeto = Reino/Facção para contexto sem histórico longo, item 42; Onda = Masmorra; Quest =
      Encontro). O título medieval fica em `narrativeTitle` sem apagar `task.name`. Marcos (`milestoneId`), tarefas do
      caminho crítico ou Quests profundas (`difficult >= 4`) viram **Chefes de Fase (Bosses)** com pré-requisitos
      (**Boss Gates**, item 36: ex. sessões mínimas, drills, Durabilidade mínima); o gate trava o enfrentamento na
      arena e o avanço do Ato RPG, mas **nunca impede concluir a tarefa real** no mural/Kanban (Q4).

### Combate em tempo real, FSM e Webhook GitHub (itens 7 a 14)

- [x] **Socket.io dedicado ao combate:** `@nestjs/websockets` + `socket.io` no namespace `/combat` (`socket.io-client`
      no Frontend) sincronizando Boss HP, estado da FSM, buffs/debuffs e golpes em tempo real; o SSE
      `GET /events/stream` (`ADR-013`) permanece intacto para invalidação de visões CRUD (Q5).
- [x] **FSM acoplada ao Foco/Bloco Maker (sem cronômetro paralelo):** estados `IDLE` (DPS=0), `CHARGING` (0–15 min,
      DPS=1×), `FLOW_STATE` (16+ min, DPS=5×) e `INTERRUPTED` (DPS=0, habilita penalidades). O palco Herói × Inimigo
      aparece dentro da **tela de Modo Foco** existente (com chave minimalista para ocultar animação durante deep work).
      `INTERRUPTED` dispara por pausa prolongada/abandono, interrupção registrada no Bloco Maker (Fatia 5 da Fase 9) ou
      evento `combo-breaker` (endpoint/evento WS pronto para o Guardião do OS da Fase 13) (Q6).
- [x] **`CRITICAL_STRIKE` (−20% Max_HP do Boss) como Prova de Entrega agnóstica de domínio:** funciona em qualquer
      projeto (idiomas, estudos, escrita, código) por duas vias, ambas com idempotência e cooldown anti-spam (1 acerto
      crítico a cada 10 min por usuário/boss): 1. **Fontes universais:** concluir um passo-chave do checklist da Quest durante o foco ou fechar um Bloco Maker
      sem interrupções na missão. 2. **Conector opcional de Webhook `push` do GitHub (itens 11–12):** só aparece quando o projeto configura
      `githubRepo`. Validação HMAC-SHA256 (`X-Hub-Signature-256` sobre raw body), idempotência por
      `X-GitHub-Delivery` + commit SHA e alvo restrito apenas à tarefa citada por tag/id ou ao Boss aberto da Onda
      atual do Projeto vinculado àquele repositório (nunca acerta combate ativo de outro projeto) (Q7).

### Energia, Sanidade, Procrastinação (`Threat_Level`) e Web Push (itens 13 a 21)

- [x] **Sanidade e porta `EnergyReader`:** `sanity` (0–100, inicia em 100) passa a viver no estado do personagem no
      servidor (respeitando `penaltiesEnabled` e `gentleMode`). `energy` é lida read-only por uma interface
      `EnergyReader` que aceita o nível discreto manual (0–100, `source: 'manual'`, sem enviar peso/biometria bruta) com
      fallback neutro `60` quando ausente (item 20), deixando a porta pronta para `source: 'health'` na Fase 17. Energia
      baixa atrasa a janela de `FLOW_STATE`, aumenta sensibilidade a `INTERRUPTED` e sugere recuperação.
      `CharacterSnapshot` e eventos WS passam a expor `energy`, `mana`, `sanity` e `buffs` versionados sem dados brutos
      sensíveis (Q8).
- [x] **Regen, `Threat_Level` e Web Push real:** após > 10 min em `INTERRUPTED`, Boss ganha `REGEN` pela fórmula
      `min(Max_HP, Current_HP + Max_HP * 0.05 * Horas_Inativas)` calculada de forma determinística por timestamp +
      varredura horária no servidor para `Threat_Level = 1 / Dias_Para_Deadline` em tarefas abertas (< 24h drena
      Sanidade e dispara alerta). **Web Push real** (`web-push` VAPID + Service Worker em `public/sw.js`, fallback
      `browserNotify`/WS) configurável (opt-in) e respeitando **quiet hours** derivadas automaticamente do bloco de Sono
      da Rotina Invisível (Fase 9) ou faixa manual configurável — resolvendo também a pendência Q10 da Fase 9 (Q9).

### Classes Metodológicas, Skill Tree Utilitária e Roguelite (itens 22 a 25, 38 a 41)

- [x] **4 Classes via Strategy (`CharacterClass`):** `adventurer` (padrão neutro), `mage` (Deep Work & Bloco Maker:
      entra mais cedo/forte em `FLOW_STATE`, bônus em Quests profundas, maior drenagem de Sanidade por interrupção),
      `rogue` (Execução Ágil, Sprints & Âncoras: DPS maior em `CHARGING`/sprints, Combo de Âncora estendido, menor perda
      de Sanidade em prazos < 24h), `guardian` (Consistência, Rotina & Prevenção: reduz `REGEN` de Boss e perda de
      Sanidade, bônus com Durabilidade alta e tarefas de prevenção). O motor e `activeModifiers` dependem apenas da
      interface `CharacterClass` (zero `if/else` espalhado). Troca livre até 1× por dia local, fora de combate ativo
      (Q10).
- [x] **Skill Tree utilitária por evidência:** 3 ramos (~9 a 12 nós: _Foco_, _Execução_, _Consistência_) que concedem
      melhorias reais, atalhos táticos e bônus mecânicos (ex.: entrada acelerada em `FLOW_STATE`, atalho de decomposição
      tática no Boss, janela extra de Combo de Âncora, +1 congelamento mensal de streak, escudo contra 1ª interrupção
      do dia, radar/ordenação por `Threat_Level`) — **nunca trancando telas ou funções básicas já existentes no app**.
      Desbloqueio exige Ponto de Habilidade (ganho por nível) + **Evidência Real** auditada no livro-razão (Quests
      profundas concluídas, blocos Maker, streak) (Q11).
- [x] **Roguelite opt-in (_Recuo ao Acampamento_):** interruptor próprio `rogueliteEnabled` (desligado por padrão e
      inativo em Modo Gentil). Se HP ou Sanidade chegar a 0, preserva Nível, XP, Moedas, Loot, Conquistas e Skill Tree,
      limpa apenas buffs/combos temporários da expedição (+25% regen no Boss atual) e restaura o herói a 70% de HP e
      Sanidade com explicação clara no razão (Q12).

### Narrativa Medieval, Landmarks, Training Arcs e Sala `/chronicles` (itens 27, 29 a 35, 37)

- [x] **Landmarks em 4 Atos e Training Arcs em 3 Atos no Grimório (`/projects`):** progresso visual sempre por
      Landmarks diegéticos (sem barra fria de `%`). Projetos normais seguem os **4 Atos** (_I. Chamado → II. Provações
      → III. Transformação → IV. Resultado_) mapeados sobre as Ondas/Marcos; projetos ou ciclos marcados como **Arco de
      Treino** seguem os **3 Atos** (_I. Base: rotina + drills → II. Intensificação: sprints + skill checks → III. Prova
      Final: Boss Gate_) (Q13).
- [x] **Nova sala `/chronicles` (`Salão de Crônicas`, `Alt+7` em `GUILD_ROOMS`):** concentra o **Diário de Aventuras**
      (linha do tempo visual de Quests/Bosses vencidos e streaks da Fase 6 sem duplicar cálculo, itens 30–31), o **NPC
      Bardo** (crônica semanal com 1 chamada de IA validada por Zod sobre contexto estruturado + fallback local, item 33)
      e as **Cenas com o Mestre** (conversa guiada 1×/semana _"o que aprendeu? o que ajustar?"_ que atualiza parâmetros do
      PTI/capacidade/pesos, item 37). Nasce funcional com layout diegético de grimório/pergaminho à luz de vela e
      `CHRONICLES_RECTS` preparado para arte pintada opcional. **Escolha Narrativa** (item 32) abre ao concluir
      Projeto/Ciclo grande, gravando epílogo e relíquia no Diário. **Saguão (`/`)** ganha elementos dinâmicos reagindo a
      streak, `Threat_Level` e crônica nova (item 29) (Q14, Q15).

## O que já existe e será reaproveitado

- `PromptRegistry` + `validated-generation.ts` + Zod v4 + `CallBudget` (`Backend/src/ai/`, `ADR-014`)
- `active-modifiers.ts`, `reward-modifiers.ts` (`PENALTY_FLOOR`), `CharacterService` + `CharacterSnapshot`,
  `GameLedgerService` e `ConsistencyService`
- `DurabilityService` (Fase 9, Fatia 4) e `RoutineService` (bloco de Sono para quiet hours)
- `PomodoroSession` (`kind: 'maker'`, `interruptions` com `source: 'os-guardian'`, Fase 9, Fatia 5)
- `LiveUpdatesModule` (`trackChanges` + SSE `ADR-013`) para avisos de geração concluída
- `heroActor.ts` (`CombatState`, `COMBAT_STATE_MAP`), `HeroAvatar.vue`, `useWellbeing.ts` e `/hero-lab` (`ADR-015` e
  `FASE-10-PIPELINE-ARTE.md`)
- `useRoomNav.ts` e `GuildRoomNav.vue` para a sala `/chronicles` (`Alt+7`)

## Fatia 1: Classes Metodológicas, Sanidade e `EnergyReader` (itens 18 a 25, 39)

### Backend

- [x] **Strategy `CharacterClass`** (`Backend/src/gamification/rules/character-classes.ts`): interface pura com
      `id`, `name`, `description`, `flowThresholdMinutes` (tempo para `FLOW_STATE`), `chargingDpsMultiplier`,
      `flowDpsMultiplier`, `interruptionSanityDrain`, `regenResistance`, `deepQuestBonusPct`,
      `anchorComboWindowMinutes` e `rewardModifiers(ctx)` (zero `if/else` espalhado no motor)
- [x] **4 estratégias concretas**: `adventurer` (padrão neutro), `mage` (foco profundo/Maker: `FLOW_STATE` mais cedo e
      mais forte, bônus em Quests profundas, maior drenagem de Sanidade ao interromper), `rogue` (agilidade/Sprints/Âncoras:
      DPS maior em `CHARGING` e janela de Combo de Âncora estendida), `guardian` (consistência/Rotina/Prevenção: reduz
      `REGEN` de Boss e perda de Sanidade, bônus com Durabilidade alta e prevenção)
- [x] **Ligação em `activeModifiers`**: `active-modifiers.ts` recebe a estratégia ativa via `ModifierState.characterClass`
      e injeta os modificadores da classe antes do `PENALTY_FLOOR`
- [x] **Sanidade e Classe no estado/razão**: `CharacterState.extra` + `GameLedgerService` (`sanity` 0–100, inicia em
      100; respeita `penaltiesEnabled` e `gentleMode`; `classId` padrão `'adventurer'` e `classChangedDay` para limite de
      troca de 1×/dia local, bloqueada durante combate ativo)
- [x] **Porta `EnergyReader`** (`Backend/src/gamification/services/energy-reader.service.ts`): interface read-only que lê
      nível discreto manual (0–100, `source: 'manual'`, sem peso/biometria bruta) e devolve fallback neutro `60` quando
      ausente (item 20), já preparada para `source: 'health'` da Fase 17
- [x] **Rotas e Snapshot**:
  - `POST /character/:userId/class` (`{ classId }`) para trocar a classe com validação de 1×/dia e fora de combate
  - `POST /character/:userId/energy` (`{ level, source: 'manual' }`) para registrar nível manual de energia
  - `character-snapshot.util.ts` (`SNAPSHOT_SCHEMA_VERSION` / aditivo): passa a preencher `energy`, `mana` (derivada de
    energia/classe ou `null` se não usada), `sanity`, `class` (`id`, `name`, `canSwitchToday`) e `buffs` sem dados
    brutos sensíveis (item 21)

### Frontend

- [x] `composables/utils/character.ts` e `useCharacter.ts`: tipar `sanity`, `energy`, `class` e `buffs` no
      `CharacterSnapshot`, adicionar `switchClass(classId)` e `setEnergyLevel(level)`
- [x] Ficha do Herói (`HeroCharacterSheet.vue` / `HeroGameSections.vue`): seletor de Classe Metodológica com descrição
      dos trade-offs, indicador de troca disponível hoje e barra de **Sanidade** ao lado de Vida/XP
- [x] `EnergyCheckin.vue` / `useWellbeing.ts`: sincronizar o nível discreto de energia (0–100, sem peso/biometria) com
      `POST /character/:userId/energy` quando alterado

### Testes

- [x] Jest: `character-classes.spec.ts` (4 estratégias, troca 1×/dia, bloqueio em combate, composição com `PENALTY_FLOOR`,
      Sanidade com Modo Gentil e `EnergyReader` com fallback `60`)
- [x] Vitest: seleção/troca de classe na Ficha do Herói e snapshot com `energy`/`sanity`/`buffs`

## Fatia 2: Gerador de Masmorras, Entidades RPG e Worker Queue (itens 1 a 6, 26, 28, 36, 42)

### Backend

- [x] **Schemas Mongoose** (`Backend/src/rpg/schemas/`):
  - `rpg-entity.schema.ts` (`rpg_entities`, com `trackChanges('rpg')`): `userId`, `taskId` (único), `projectId`,
    `waveId`, `kind` (`encounter | boss | dungeon`), `narrativeTitle`, `monsterType` (`goblin | slime | golem | boss`),
    `maxHp`, `currentHp`, `status` (`active | defeated`), `gates` (`minSessions`, `minDrills`, `minDurability`),
    `generationVersion`, `generationSource` (`ai | procedural`), `rawResponse`, `validatedEntity`
  - `realm-lore.schema.ts` (`realm_lore`): contexto estruturado por Projeto (`realmName`, `faction`, `tone`,
    `summary`), evitando histórico longo (item 42)
  - `rpg-generation-job.schema.ts` (`rpg_generation_jobs`, com `trackChanges('rpg')`): `taskId`, `status`
    (`queued | running | succeeded | failed`), `attempts`, `nextRunAt`, `idempotencyKey` (`taskId:version`),
    `generationVersion`, `lastError`
- [x] **Worker Queue em processo** (`RpgQueueService`, padrão `P-01` do `AgentRunStore`):
  - Retomada de jobs `running`/`queued` no `onApplicationBootstrap`
  - Backoff exponencial em falhas, idempotência por `idempotencyKey` e replay determinístico (mesmo input + versão →
    mesmo resultado, item 5)
- [x] **Prompt + Zod + Fallback procedural**:
  - Registrar prompt `rpg.generate-entity` no `PromptRegistry` (`Backend/src/ai/registry/`) com esquema Zod estrito
    (respostas inválidas são rejeitadas e reprocessadas conforme item 3)
  - Gerador procedural determinístico local (semente `taskId` + versão) para lotes WBS, IA desligada ou acima do teto
    diário (`rpgAiMaxPerDay` em `settings.defaults.ts`)
  - Upkeeps (`task.kind === 'upkeep'`) nunca geram entidade RPG
- [x] **Ouvinte e Boss Gates**:
  - Ouvinte de `task.created` (unitário) enfileira job sem bloquear `POST /tasks`; `task.bulk_created` usa gerador
    procedural em lote
  - `BossGateService`: avalia `gates` (sessões no projeto/tarefa, drills concluídos, `DurabilityService.state`) e
    bloqueia apenas o enfrentamento na arena/avanço de Ato RPG — nunca bloqueia `concludeTask` no mural/Kanban
- [x] **Rotas** (`RpgController`): `GET /rpg/entities?projectId=&taskId=`, `GET /rpg/jobs/:taskId`,
      `POST /rpg/entities/:taskId/conjure` (IA sob demanda), `GET /rpg/realms/:projectId`

### Frontend

- [x] `composables/useRpgEntities.ts` e atualização via `LiveUpdates` (`views.ts` mapeando `rpg` para atualizar a UI
      automaticamente quando o job concluir)
- [x] Estado de carregamento **"Mago conjurando o portal"** no cartão da tarefa/detalhe enquanto o job estiver em
      `queued`/`running` (item 6)
- [x] Exibição do `narrativeTitle` ao lado do título real (sem sobrescrever `task.name`), badge de **Chefe de Fase** e
      lista de pré-requisitos (**Boss Gates**) quando travado, além do botão _"Conjurar com IA"_ para itens gerados
      proceduralmente

### Testes

- [x] Jest: fila (enfileirar sem bloquear `POST /tasks`, retries + backoff, idempotência, replay determinístico, retomada
      no boot), rejeição de JSON inválido no Zod, respeito a `rpgAiMaxPerDay`, Upkeep ignorado, avaliação de Boss Gate
- [x] Vitest: estado _"Mago conjurando o portal"_, exibição de `narrativeTitle` e Boss Gate no cartão

## Fatia 3: Motor de Combate — FSM, Socket.io, Regen e Crítico Universal (itens 7 a 14)

### Infra / Pacotes

- [x] Instalar no Backend: `@nestjs/websockets`, `@nestjs/platform-socket.io`, `socket.io`
- [x] Instalar no Frontend: `socket.io-client`

### Backend

- [x] **FSM pura de combate** (`Backend/src/combat/rules/combat-fsm.util.ts`):
  - Estados `IDLE` (DPS=0), `CHARGING` (0–15 min, DPS=1×), `FLOW_STATE` (16+ min, DPS=5×), `INTERRUPTED` (DPS=0,
    habilita penalidades)
  - Acoplada à `CharacterClass` (Fatia 1) e à `EnergyReader` (energia baixa aumenta limiar de `FLOW_STATE` e risco de
    `INTERRUPTED`)
  - Cálculo de `REGEN` após > 10 min em `INTERRUPTED`: `min(Max_HP, Current_HP + Max_HP * 0.05 * Horas_Inativas)`
- [x] **Serviço e Gateway Socket.io** (`Backend/src/combat/`):
  - `CombatState` persistido por usuário (`combat_sessions`) + `CombatService` (iniciar combate em `taskId`, tick de DPS,
    pausar/interromper, aplicar `REGEN` por timestamp, finalizar vitória ao zerar HP ou concluir tarefa)
  - `CombatGateway` (`@WebSocketGateway({ namespace: '/combat' })`): emite `combat:state`, `combat:damage`,
    `combat:critical_strike`, `combat:interrupted` em tempo real; recebe `combo-breaker` (ponto pronto para o Guardião
    do OS da Fase 13)
  - Reagir a `pomodoro.session_logged` (ou início/fim em tempo real via WS/REST) mantendo `IDLE/CHARGING/FLOW_STATE/INTERRUPTED`
    sincronizados com Foco e Bloco Maker
- [x] **`CRITICAL_STRIKE` (−20% Max_HP do Boss) agnóstico de domínio**:
  - `CriticalStrikeService`: aplica −20% do `Max_HP` do Boss com idempotência por chave do gatilho e cooldown anti-spam
    de 10 min por usuário/boss; emite `combat:critical_strike` via Socket.io
  - **Gatilhos universais** (qualquer projeto): concluir passo-chave do checklist em foco (`task.progress_updated` /
    endpoint dedicado) ou concluir Bloco Maker sem interrupções (`pomodoro.session_logged` com `kind: 'maker'` e
    `interruptionCount === 0`)
  - **Conector opcional GitHub** (`POST /webhooks/github` + `githubRepo` no schema `Project`): valida HMAC-SHA256
    (`X-Hub-Signature-256` sobre raw body — garantir `rawBody: true` no NestJS), checa idempotência por
    `X-GitHub-Delivery` + commit SHA e resolve o alvo **apenas** na tarefa citada por tag/id ou no Boss aberto da Onda
    atual do Projeto ligado àquele `githubRepo` (nunca acerta combate ativo de outro projeto)

### Frontend

- [x] `composables/useCombatSocket.ts` e `stores/combat.ts`: conexão Socket.io em `/combat`, reconexão, estado da FSM,
      HP do Boss em tempo real, dano acumulado, `CRITICAL_STRIKE` e evento `combo-breaker`
- [x] Integração no **Modo Foco** (`PomodoroWidget.vue` / `usePomodoro.ts`): iniciar/pausar/interromper/concluir foco ou
      Bloco Maker dirige a sessão de combate; marcar item do checklist durante foco dispara verificação de crítico
      universal
- [x] Campo opcional `githubRepo` (ex.: `owner/repo`) nas configurações/edição do Projeto (escondido/irrelevante para
      projetos não técnicos)

### Testes

- [x] Jest: transições da FSM (`IDLE → CHARGING → FLOW_STATE → INTERRUPTED`), DPS por classe e energia, `REGEN` por
      timestamp, `CRITICAL_STRIKE` universal (passo do checklist e Bloco Maker limpo), cooldown de 10 min,
      HMAC-SHA256 / idempotência / isolamento de `githubRepo` no webhook
- [x] Vitest: `stores/combat.ts` e `useCombatSocket.ts` com mock do cliente Socket.io

## Fatia 4: Procrastinação (`Threat_Level`), Web Push e Roguelite (itens 15 a 17, 40 + Q10 Fase 9)

### Infra / Pacotes

- [x] Instalar `web-push` e `@types/web-push` no Backend (configurar chaves VAPID em `.env` e fallback seguro quando
      chaves não existirem em teste/dev)
- [x] Criar Service Worker `Frontend/public/sw.js` para receber e exibir notificações Web Push com app fechado

### Backend

- [x] **Varredura horária de `Threat_Level`** (`ThreatScannerService`):
  - Cron/intervalo horário (desligado em `NODE_ENV === 'test'`, expondo método `scanNow()` testável) que calcula
    `Threat_Level = 1 / Dias_Para_Deadline` em tarefas abertas (`Quest`)
  - Tarefas com prazo < 24h drenam `sanity` proporcionalmente ao `Threat_Level` (respeitando `penaltiesEnabled` e
    `gentleMode`) e disparam alerta _"O Golem está em fúria! Defenda-se!"_ (com idempotência por tarefa/dia)
- [x] **Web Push + Quiet Hours** (`NotificationsPushModule` / `PushService`):
  - Schema `push_subscriptions` (`userId`, `endpoint`, `keys`) + rotas `GET /notifications/push/vapid-key`,
    `POST /notifications/push/subscribe`, `DELETE /notifications/push/subscribe`
  - **Quiet hours**: lê automaticamente o bloco `sleep` da Rotina Invisível (`RoutineService`, Fase 9) ou faixa manual
    configurável (`quietHoursStart`/`quietHoursEnd` em `Settings`), adiando/suprimindo push fora da janela (resolve
    também o push com app fechado do ritual _"Encerrar o dia"_, Q10 da Fase 9)
  - Configurações opt-in (`pushNotificationsEnabled` em `Settings`, padrão `false`)
- [x] **Roguelite opt-in (_Recuo ao Acampamento_)**:
  - Interruptor `rogueliteEnabled` em `Settings` (padrão `false`; inativo se `gentleMode` estiver ligado)
  - Quando `hp <= 0` ou `sanity <= 0`: preserva Nível, XP, Moedas, Loot, Conquistas e Skill Tree; limpa apenas
    buffs/combos temporários da expedição, aplica +25% regen no Boss atual e restaura Herói a 70% de HP e Sanidade
    com lançamento explicativo no livro-razão

### Frontend

- [x] `composables/usePushNotifications.ts`: registro do `sw.js`, pedido opt-in de permissão do navegador, envio da
      assinatura para o Backend e fallback para `browserNotify`/WS quando push estiver desligado ou indisponível
- [x] `SettingsDialog.vue`: controles para Web Push opt-in, quiet hours (usar sono da rotina ou manual) e interruptor
      _Modo Roguelite (Recuo ao Acampamento)_
- [x] Modal/aviso diegético de _Recuo ao Acampamento_ quando o Roguelite disparar e selo de ameaça (`Threat_Level`) nas
      tarefas em fúria (< 24h)

### Testes

- [x] Jest: cálculo de `Threat_Level`, drenagem de Sanidade < 24h, quiet hours lendo bloco de Sono da rotina, envio
      mockado de `web-push` respeitando opt-in/quiet hours, transição Roguelite preservando inventário/skills
- [x] Vitest: `usePushNotifications`, configurações de push/roguelite e banner de `Threat_Level`

## Fatia 5: Árvore de Habilidades Utilitárias por Evidência (itens 38, 41)

### Backend

- [x] **Catálogo versionado de Skill Tree** (`Backend/src/gamification/rules/skill-tree.catalog.ts`):
  - 3 ramos (~9 a 12 nós no total): **Foco** (ex.: entrada acelerada em `FLOW_STATE`, escudo contra 1ª interrupção do
    dia), **Execução** (ex.: janela extra no Combo de Âncora, atalho de decomposição tática no Boss), **Consistência**
    (ex.: +1 congelamento mensal de streak, radar/ordenação por `Threat_Level`)
  - Regra de ouro: nenhum nó tranca tela ou funcionalidade básica que já existe no app
- [x] **Verificador de Evidência Real** (`SkillTreeService`):
  - Lê o livro-razão (`GameLedgerService`) para comprovar evidência mínima (ex.: X Quests profundas concluídas, Y
    blocos Maker completos, streak de Z dias) — impedindo grind artificial por micro-tarefas triviais (item 41)
  - Valida gasto de Ponto de Habilidade ganho por nível e persiste `unlockedSkillIds` em `CharacterState`
  - Rotas `GET /character/:userId/skills` e `POST /character/:userId/skills/unlock` (`{ skillId }`)
- [x] **Integração real nos serviços**: aplicar bônus dos nós desbloqueados em `CombatFsm`, `activeModifiers`,
      `ConsistencyService` (`freezesPerMonth`) e ordenação do `day-plan`

### Frontend

- [x] `features/hero/components/HeroSkillTree.vue` + aba dedicada na `HeroCharacterSheet.vue`: visualização dos 3
      ramos, pontos disponíveis, barra de **Evidência Real** por nó (quanto falta no livro-razão) e botão de desbloqueio
- [x] Destaque das utilidades desbloqueadas no radar/ordenação de ameaças e no HUD de combate

### Testes

- [x] Jest: verificação anti-grind (micro-tarefas não contam como Quests profundas), pré-requisitos por ramo, consumo de
      ponto de nível, efeito real de cada nó nos serviços
- [x] Vitest: `HeroSkillTree.vue` (nós bloqueados por falta de evidência vs desbloqueáveis vs ativos)

## Fatia 6: Landmarks, Training Arcs, Saguão Vivo e Sala `/chronicles` (itens 27, 29 a 35, 37)

### Backend

- [x] **Landmarks (4 Atos) e Training Arcs (3 Atos)**:
  - Adicionar `narrativeMode` (`'journey' | 'training-arc'`, padrão `'journey'`) no schema `Project` e no DTO
  - Serviço `NarrativeProgressService`: calcula progresso por **Landmarks** sobre Ondas/Marcos para **4 Atos**
    (_Chamado, Provações, Transformação, Resultado_) ou **3 Atos** (_Base, Intensificação, Prova com Boss Gate_)
- [x] **Diário, Bardo, Cena com o Mestre e Escolha Narrativa** (`Backend/src/chronicles/`):
  - Schemas `chronicle_entries` (vitórias, epílogos, relíquias, crônicas semanais do Bardo e notas do Mestre)
  - **NPC Bardo**: prompt `chronicles.bard-weekly` no `PromptRegistry` + Zod consumindo contexto estruturado (`realm_lore`
    - vitórias + streaks da `ConsistencyService` sem duplicar cálculo, item 31) + fallback determinístico local
  - **Cena com o Mestre** (1×/semana): conversa guiada curta (_"o que aprendeu? o que ajustar?"_) que registra insight e
    ajusta parâmetros reais (capacidade/pesos do PTI/Settings)
  - **Escolha Narrativa** (item 32): ao concluir Projeto/Ciclo grande, oferece escolha de desfecho que grava epílogo +
    relíquia no Diário
  - Rotas `GET /chronicles/:userId`, `POST /chronicles/:userId/bard/generate`, `POST /chronicles/:userId/mentor-scene`,
    `POST /chronicles/:userId/project-ending`

### Frontend

- [x] **Grimório (`/projects`)**: substituir barra fria de `%` pelo componente `ProjectLandmarks.vue` (4 Atos ou 3 Atos
      no modo Arco de Treino) e seletor de modo na criação/edição do projeto; modal de **Escolha Narrativa** ao concluir
      projeto/ciclo
- [x] **Nova sala `/chronicles` (`Salão de Crônicas`, `Alt+7`)**:
  - Registrar `'chronicles'` em `GUILD_ROOMS` (`useRoomNav.ts`) e `GuildRoomNav.vue`
  - `Frontend/pages/chronicles/index.vue` + `features/chronicles/` (`CHRONICLES_RECTS` pronto para pintura opcional,
    layout diegético funcional em grimório/pergaminho à luz de vela) com 3 painéis: **Diário de Aventuras**, **Crônica
    do Bardo** e **Cena com o Mestre**
- [x] **Saguão (`/`) dinâmico** (`pages/index.vue` / `GuildHall*`): estandartes/brasas/avisos reagindo ao streak atual,
      `Threat_Level` alto e aviso de crônica nova do Bardo (item 29)

### Testes

- [x] Jest: cálculo de 4 Atos / 3 Atos, Bardo (IA mockada + fallback local + reuso de streak), Cena com o Mestre
      atualizando PTI/pesos, Escolha Narrativa
- [x] Vitest: `ProjectLandmarks.vue`, `useRoomNav` (`Alt+7`), `/chronicles` e elementos dinâmicos do Saguão

## Fatia 7: Player 2D de Ação, Scripts Blender/Packer, Monstros e Palco no Modo Foco (itens 43 a 54)

### Scripts / Pipeline de Arte (fora do runtime do app)

- [x] `scripts/action-sprites/blender_render.py`: render em lote no Blender com câmera fixa 3/4 lateral e PNG com fundo
      transparente (item 46)
- [x] `scripts/action-sprites/pack_sprites.py` (ou `.mjs`): empacota PNGs em folha WebP + `manifest.json` (`frames`,
      `fps`, `loop`, `frameSize`, `layers`) respeitando orçamento de tamanho (item 47)
- [x] `.gitignore` bloqueando FBX crus do Mixamo e referências pessoais + `scripts/action-sprites/LICENSES.md` para
      origem/licença dos assets (itens 43, 53)
- [x] Gerador de sprites sintéticos de prova (círculo/silhueta com 4 ações) para validar o player antes dos renders do
      Blender chegarem

### Frontend

- [x] `ActionSpritePlayer.vue` (`features/hero/components/`): toca folha WebP via `manifest.json`, pausa automaticamente
      quando fora da tela (`IntersectionObserver`), respeita `prefers-reduced-motion`, compõe camadas de equipamento por
      slot/tier no mesmo esqueleto (item 51) e cai para `HeroAvatar`/retrato quando `pendingArt` ou sem folha disponível
      (item 54)
- [x] **Tabelas de estados e ações**:
  - `heroActor.ts`: mapear todas as 9 ações do item 49 (`idle`, `run`, `attack`, `defend`, `hit`, `victory`, `gather`,
    `flee`, `hide`) e ligar `COMBAT_STATE_MAP` sem quebrar enquanto a arte final não chega (item 50)
  - `monsterActors.ts` (`goblin`, `slime`, `boss`): cada monstro com sua própria tabela de estados/ações e player
    independente (item 52)
- [x] **Palco no Modo Foco + `/hero-lab`**:
  - `CombatStage.vue` montado dentro da tela de Modo Foco (`PomodoroWidget.vue`) mostrando Herói × Inimigo, barra de HP
    do Boss, estado da FSM (`CHARGING` / `FLOW_STATE` / `INTERRUPTED`), `CRITICAL_STRIKE` e chave minimalista para ocultar
    a animação durante deep work
  - Aba **"Ação 2D"** em `/hero-lab` (`pages/hero-lab.vue`) para testar as ações, camadas e monstros com o player 2D

### Testes

- [x] Vitest: `ActionSpritePlayer.vue` (carregamento de `manifest.json`, `IntersectionObserver`, `prefers-reduced-motion`,
      fallback para retrato), `heroActor` (9 ações + `COMBAT_STATE_MAP`), `monsterActors` (`goblin`/`slime`) e aba do
      `/hero-lab`

## Fatia 8: pixel art e combate encenado (decidida depois do plano)

Direção de arte de 12 e 13/12/2026 ([FASE-10-ARTE-DIRECAO.md](FASE-10-ARTE-DIRECAO.md)): o app mostra pixel art, não os
renders pintados. O que ainda falta fora desta lista está em [FASE-10-PENDENCIAS.md](FASE-10-PENDENCIAS.md).

- [x] Paleta única, sala com tochas, efeitos e números de dano em pixel art
- [x] Herói Aprendiz, goblin, golem, slime e Cavaleiro Vazio (chefe) em pixel art, com cabeças desenhadas
- [x] Palco do foco em tela cheia, com o cenário ampliado
- [x] Corpo dos personagens com linhas e volume (passe de profundidade no render)
- [x] Luta encenada: avançar, golpear, defender, apanhar e recuar conforme o estado do foco
- [ ] Roupas por tier, capa e espada curta em pixel art (item 51)
- [ ] Cenas de pausa e de foco pausado (`gather` e `hide`)

## Fechamento

- [x] Atualizar `REQUISITOS.md` (marcar os itens, 54/54)
- [x] ADR da fase em `Project/adr/`
- [x] Testes completos do Backend e do Frontend, `vue-tsc`, `lint`, `lint:deps`, `lint:size` e `build`
