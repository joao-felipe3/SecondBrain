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
      (`generationVersion`, `rawResponse`, `validatedEntity`). Enquanto o job roda, a UI exibe *"Mago conjurando o
      portal"* e atualiza via `trackChanges`/`LiveUpdates` (Q3).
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
      crítico a cada 10 min por usuário/boss):
      1. **Fontes universais:** concluir um passo-chave do checklist da Quest durante o foco ou fechar um Bloco Maker
         sem interrupções na missão.
      2. **Conector opcional de Webhook `push` do GitHub (itens 11–12):** só aparece quando o projeto configura
         `githubRepo`. Validação HMAC-SHA256 (`X-Hub-Signature-256` sobre raw body), idempotência por
         `X-GitHub-Delivery` + commit SHA e alvo restrito apenas à tarefa citada por tag/id ou ao Boss aberto da Onda
         atual do Projeto vinculado àquele repositório (nunca acerta combate ativo de outro projeto) (Q7).

### Energia, Sanidade, Procrastinação (`Threat_Level`) e Web Push (itens 13 a 21)

- [x] **Sanidade e porta `EnergyReader`:** `sanity` (0–100, inicia em 100) passa a viver no estado do personagem no
      servidor (respeitando `penaltiesEnabled` e `gentleMode`). `energy` é lida read-only por uma interface
      `EnergyReader` que aceita o nível discreto manual (0–100, `source: 'manual'`, sem enviar peso/biometria bruta) com
      fallback neutro `60` quando ausente (item 20), deixando a porta pronta para `source: 'health'` na Fase 14. Energia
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
- [x] **Skill Tree utilitária por evidência:** 3 ramos (~9 a 12 nós: *Foco*, *Execução*, *Consistência*) que concedem
      melhorias reais, atalhos táticos e bônus mecânicos (ex.: entrada acelerada em `FLOW_STATE`, atalho de decomposição
      tática no Boss, janela extra de Combo de Âncora, +1 congelamento mensal de streak, escudo contra 1ª interrupção
      do dia, radar/ordenação por `Threat_Level`) — **nunca trancando telas ou funções básicas já existentes no app**.
      Desbloqueio exige Ponto de Habilidade (ganho por nível) + **Evidência Real** auditada no livro-razão (Quests
      profundas concluídas, blocos Maker, streak) (Q11).
- [x] **Roguelite opt-in (*Recuo ao Acampamento*):** interruptor próprio `rogueliteEnabled` (desligado por padrão e
      inativo em Modo Gentil). Se HP ou Sanidade chegar a 0, preserva Nível, XP, Moedas, Loot, Conquistas e Skill Tree,
      limpa apenas buffs/combos temporários da expedição (+25% regen no Boss atual) e restaura o herói a 70% de HP e
      Sanidade com explicação clara no razão (Q12).

### Narrativa Medieval, Landmarks, Training Arcs e Sala `/chronicles` (itens 27, 29 a 35, 37)

- [x] **Landmarks em 4 Atos e Training Arcs em 3 Atos no Grimório (`/projects`):** progresso visual sempre por
      Landmarks diegéticos (sem barra fria de `%`). Projetos normais seguem os **4 Atos** (*I. Chamado → II. Provações
      → III. Transformação → IV. Resultado*) mapeados sobre as Ondas/Marcos; projetos ou ciclos marcados como **Arco de
      Treino** seguem os **3 Atos** (*I. Base: rotina + drills → II. Intensificação: sprints + skill checks → III. Prova
      Final: Boss Gate*) (Q13).
- [x] **Nova sala `/chronicles` (`Salão de Crônicas`, `Alt+7` em `GUILD_ROOMS`):** concentra o **Diário de Aventuras**
      (linha do tempo visual de Quests/Bosses vencidos e streaks da Fase 6 sem duplicar cálculo, itens 30–31), o **NPC
      Bardo** (crônica semanal com 1 chamada de IA validada por Zod sobre contexto estruturado + fallback local, item 33)
      e as **Cenas com o Mestre** (conversa guiada 1×/semana *"o que aprendeu? o que ajustar?"* que atualiza parâmetros do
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

- [ ] Interface `CharacterClass` (Strategy) com DPS, sensibilidade a `INTERRUPTED`, modificação de Sanidade e
      modificadores de recompensa (sem `if/else` no motor)
- [ ] 4 estratégias concretas: `adventurer`, `mage`, `rogue`, `guardian`, plugadas em `activeModifiers`
- [ ] Persistência da classe no estado do personagem e troca configurável (até 1×/dia local, fora de combate ativo)
- [ ] Sanidade (`sanity` 0–100) no razão/estado do personagem (respeitando `penaltiesEnabled` e `gentleMode`)
- [ ] Porta `EnergyReader` (read-only, `source: 'manual'` 0–100 + fallback neutro `60`, pronta para `health` da Fase 14)
- [ ] `CharacterSnapshot` versionado expondo `energy`, `mana`, `sanity` e `buffs` sem dados brutos sensíveis (item 21)
- [ ] UI na Ficha do Herói e Configurações para escolher/trocar Classe e informar nível manual de energia
- [ ] Testes Jest (estratégias, troca 1×/dia, composição com `PENALTY_FLOOR`, Sanidade, `EnergyReader` fallback) e Vitest

## Fatia 2: Gerador de Masmorras, Entidades RPG e Worker Queue (itens 1 a 6, 26, 28, 36, 42)

- [ ] Schemas `rpg_entities` (Quest/Boss/Dungeon + `narrativeTitle`, `generationVersion`, `rawResponse`,
      `validatedEntity`, `gates`) e `realm_lore` (Projeto = Reino/Facção estruturado)
- [ ] Fila persistida em Mongo (`rpg_generation_jobs`, padrão `P-01` do `AgentRunStore`) com retries, backoff,
      idempotência por `taskId` + versão, replay determinístico e retomada no boot
- [ ] `POST /tasks` unitário para Quests enfileira geração sem bloquear; proteção de cota (`rpgAiMaxPerDay`) e lotes
      WBS com gerador procedural determinístico local + botão sob demanda para conjurar IA
- [ ] Prompt no `PromptRegistry` + schema Zod estrito (`validated-generation.ts`) para entidade RPG + `narrativeTitle`
- [ ] Boss Gates (item 36: critérios configuráveis como sessões, drills, Durabilidade mínima) travando apenas a arena RPG,
      nunca a conclusão da tarefa real
- [ ] Frontend: loading state *"Mago conjurando o portal"* atualizado via `LiveUpdates`, exibição de `narrativeTitle` e
      gates no cartão/grimório
- [ ] Testes Jest (fila, backoff, idempotência, replay, Zod inválido rejeitado/reprocessado, teto diário, Upkeep fora,
      gate de Boss) e Vitest

## Fatia 3: Motor de Combate — FSM, Socket.io, Regen e Webhook GitHub (itens 7 a 14)

- [ ] Instalar `@nestjs/websockets`, `@nestjs/platform-socket.io`, `socket.io` (Backend) e `socket.io-client` (Frontend)
- [ ] FSM pura de combate (`IDLE`, `CHARGING`, `FLOW_STATE`, `INTERRUPTED`) com DPS 0 / 1× / 5×, acoplada à
      `CharacterClass` e influenciada por `EnergyReader` (baixa energia reduz janela de `FLOW_STATE` e aumenta risco de
      interrupção)
- [ ] Fórmula de `REGEN` após > 10 min em `INTERRUPTED`: `min(Max_HP, Current_HP + Max_HP * 0.05 * Horas_Inativas)`
- [ ] Gateway Socket.io (`/combat`) sincronizando Boss HP, FSM, buffs e eventos em tempo real; ponto `combo-breaker`
      pronto para Fase 13
- [ ] `CRITICAL_STRIKE` (−20% Max_HP do Boss) agnóstico de domínio: gatilho universal (passo-chave do checklist em foco
      ou Bloco Maker sem interrupções) + conector opcional `POST /webhooks/github` (HMAC-SHA256, idempotência por
      delivery/SHA, restrito a tag/id ou `githubRepo` do projeto) com cooldown de 10 min
- [ ] Acoplar início/pausa/interrupção/fim do Foco e Bloco Maker à sessão de combate no servidor e no cliente
- [ ] Testes Jest (transições FSM, DPS por estado e energia, regen por timestamp, crítico universal,
      HMAC/idempotência/isolamento de `githubRepo` do webhook) e Vitest (store/cliente `/combat`)

## Fatia 4: Procrastinação (`Threat_Level`), Web Push e Roguelite (itens 15 a 17, 40 + Q10 Fase 9)

- [ ] Varredura horária no servidor calculando `Threat_Level = 1 / Dias_Para_Deadline` em tarefas abertas; < 24h drena
      Sanidade e gera alerta (*"O Golem está em fúria! Defenda-se!"*)
- [ ] `web-push` (VAPID opt-in), rotas de inscrição push (`/notifications/push`), Service Worker `Frontend/public/sw.js`
      e fallback `browserNotify`/WS
- [ ] Quiet hours derivadas automaticamente do bloco de Sono da Rotina Invisível (Fase 9) ou faixa manual configurável
      (resolve também o push com app fechado da Fase 9 Q10)
- [ ] Mecânica Roguelite opt-in (`rogueliteEnabled`, inativo em Modo Gentil): *Recuo ao Acampamento* quando HP ou
      Sanidade zera (preserva Nível, XP, Moedas, Loot e Skill Tree; limpa buffs temporários e restaura 70%)
- [ ] Testes Jest (`Threat_Level`, drenagem de Sanidade, quiet hours com sono da rotina, Roguelite) e Vitest

## Fatia 5: Árvore de Habilidades Utilitárias por Evidência (itens 38, 41)

- [ ] Catálogo versionado de nós em 3 ramos (*Foco*, *Execução*, *Consistência*, ~9 a 12 nós) com melhorias reais e
      atalhos sem trancar recursos básicos do app
- [ ] Verificador de **Evidência Real** no livro-razão (Quests profundas, blocos Maker, streak) + gasto de Ponto de
      Habilidade por nível
- [ ] Aplicação dos nós ativos nos serviços (entrada acelerada em `FLOW_STATE`, janela extra de Combo de Âncora, escudo
      contra 1ª interrupção do dia, ordenação/radar de `Threat_Level`, etc.)
- [ ] UI da Árvore de Habilidades na Ficha do Herói com requisitos de evidência transparentes
- [ ] Testes Jest (evidência mínima, anti-grind, desbloqueio e efeito real) e Vitest

## Fatia 6: Landmarks, Training Arcs, Saguão Vivo e Sala `/chronicles` (itens 27, 29 a 35, 37)

- [ ] Landmarks em 4 Atos (*Chamado, Provações, Transformação, Resultado*) no Grimório (`/projects`) sem barra fria de
      `%`
- [ ] Modo **Arco de Treino** em 3 Atos (*Base, Intensificação, Prova com Boss Gate*) configurável em projetos/ciclos
- [ ] Escolha Narrativa (item 32) ao concluir Projeto/Ciclo grande, gravando epílogo e relíquia no Diário
- [ ] Nova sala `/chronicles` (`Salão de Crônicas`, `Alt+7` em `GUILD_ROOMS`, `CHRONICLES_RECTS`): Diário de Aventuras
      (integrado aos streaks da Fase 6), NPC Bardo (crônica semanal via `PromptRegistry` + Zod + fallback local) e Cenas
      com o Mestre (1×/semana atualizando PTI/pesos/capacidade)
- [ ] Saguão (`/`) dinâmico reagindo a streak, `Threat_Level` e crônica semanal nova (item 29)
- [ ] Testes Jest (Bardo, Cenas com o Mestre, Escolha Narrativa, 4 Atos / 3 Atos) e Vitest (`/chronicles`, `useRoomNav`
      Alt+7, Grimório)

## Fatia 7: Player 2D de Ação, Scripts Blender/Packer, Monstros e Palco no Modo Foco (itens 43 a 54)

- [ ] Scripts em `scripts/action-sprites/`: render em lote Blender (câmera 3/4 lateral, PNG transparente) + empacotador
      WebP + `manifest.json` + `.gitignore` bloqueando FBX crus do Mixamo + registro de licença/origem
- [ ] `ActionSpritePlayer` 2D (pausa fora da tela via `IntersectionObserver`, respeita `prefers-reduced-motion`, camadas
      de equipamento por slot/tier e fallback para retrato/`HeroAvatar` quando `pendingArt` ou sem folha WebP)
- [ ] Tabelas de estados e ações: Herói (9 ações do item 49 ligadas ao `heroActor` e `COMBAT_STATE_MAP` sem
      `pendingArt` quebrado) + Monstros (`goblin`, `slime`) com tabela própria
- [ ] Palco Herói × Inimigo integrado à tela de Modo Foco (com interruptor minimalista para ocultar animação) e aba de
      prova no `/hero-lab` com sprites sintéticos de validação
- [ ] Testes Vitest (player 2D, manifesto, fallback, `COMBAT_STATE_MAP`, monstros e `/hero-lab`)

## Fechamento

- [ ] Atualizar `REQUISITOS.md` (marcar os itens, 54/54)
- [ ] ADR da fase em `Project/adr/`
- [ ] Testes completos do Backend e do Frontend, `vue-tsc`, `lint`, `lint:deps`, `lint:size` e `build`
