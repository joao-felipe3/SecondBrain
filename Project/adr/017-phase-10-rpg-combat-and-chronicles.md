# ADR-017: Fase 10: Narrativa, Motor RPG, Combate em Tempo Real e Crônicas

- **Status**: Aceito (2026-12-10)
- **Contexto**: A Fase 10 transforma o trabalho diário do SecondBrain em progressão RPG sem bloquear nenhuma tarefa real no Kanban/Mural e sem privilegiar projetos técnicos sobre projetos generalistas.

## Decisões

1. **Classes Metodológicas (Strategy) e Portas Limpas**:
   - `CharacterClass` (`adventurer`, `mage`, `rogue`, `guardian`) concentra parâmetros de combate, limiar de `FLOW_STATE` e modificadores de recompensa no pipeline de `activeModifiers`, evitando `if/else` espalhado.
   - `EnergyReaderService` lê energia discreta (0–100) com fallback neutro `60`, preparando a entrada biométrica, que ficou na Fase 17 (decisão de 19/12/2026).

2. **Gerador de Masmorras, Fila em Mongo e Boss Gates**:
   - `RpgQueueService` processa criações unitárias em background no MongoDB (`rpg_generation_jobs`) com backoff exponencial, retomada no boot, `PromptRegistry` + Zod (`rpg.generate-entity`) e fallback procedural determinístico (obrigatório para lotes WBS e teto `rpgAiMaxPerDay`).
   - `BossGateService` restringe apenas a arena RPG, nunca impedindo `concludeTask`.

3. **Motor de Combate (FSM + Socket.io) e Crítico Agnóstico de Domínio**:
   - `CombatFsmUtil` e `CombatGateway` (`/combat`) mantêm `IDLE`, `CHARGING` (1×), `FLOW_STATE` (5×) e `INTERRUPTED` + `REGEN` após > 10 min, com ponto de entrada `combo-breaker` para a Fase 13.
   - `CRITICAL_STRIKE` (−20% `Max_HP`) é acionado universalmente por passos do checklist ou Bloco Maker sem interrupções; o webhook GitHub (`POST /webhooks/github` com HMAC-SHA256 sobre `rawBody`) é opcional e isolado ao `githubRepo` vinculado.

4. **Procrastinação (`Threat_Level`), Web Push com Quiet Hours e Roguelite**:
   - `ThreatScannerService` calcula `1 / Dias_Para_Deadline` e drena Sanidade apenas abaixo de 24h (respeitando `gentleMode` e `penaltiesEnabled`).
   - `PushService` respeita opt-in e Quiet Hours baseados no bloco `sleep` da `RoutineService`.
   - `RogueliteService` restaura 70% de HP/Sanidade preservando Nível, XP, Moedas, Loot e Skill Tree.

5. **Skill Tree por Evidência, Landmarks, Crônicas e Player 2D**:
   - `SkillTreeService` valida evidência real no livro-razão (`GameLedgerService`), bloqueando grind por micro-tarefas triviais.
   - `NarrativeProgressService` (4 Atos / 3 Atos), `ChroniclesService` (Bardo semanal com `chronicles.bard-weekly`, Cena com o Mestre 1×/semana, Escolha Narrativa) e sala `/chronicles` (`Alt+7`).
   - `ActionSpritePlayer.vue` e `CombatStage.vue` rodam folhas com `manifest.json`, `IntersectionObserver`, `prefers-reduced-motion` e fallback seguro para retrato/emoji.

## Revisão (11/12/2026): ligações que faltavam

A verificação da fase mostrou peças prontas e testadas isoladamente, mas não ligadas entre si. Decisões da correção:

- **O Modo Foco fala com o combate por REST**, em fila (uma ação de cada vez). O socket `/combat` só traz o que o
  servidor decide sozinho: dano, crítico e interrupção.
- **Fim de pomodoro não derrota o inimigo.** Só a tarefa real concluída derrota (ouvinte de `task.completed`).
  Correção de 31/12/2026: o tempo de foco e o crítico também derrotavam, porque a vida (95 a 460) acabava nos primeiros
  minutos. Agora eles deixam o inimigo com pelo menos 1 de vida, a vida máxima dura os pomodoros planejados
  (`computeMaxHp`) e, ao começar um foco numa tarefa ainda aberta, um inimigo caído se levanta com a vida cheia.
- **Tempo creditado por tick tem teto** (`MAX_TICK_SECONDS`): app fechado não vira dano.
- **Pausar não é falta.** Perde Sanidade só quem registra interrupção ou quebra o combo.
- **O servidor decide o Recuo ao Acampamento** (ouve `game.reward_granted` e confere após drenar Sanidade); a tela só
  avisa, pelo `retreatAt` do snapshot.
- **Boss Gate** vale no início do combate e no acerto crítico.
- `tests/integration/combat-wiring.spec.ts` sobe o app inteiro para pegar ligação quebrada.

## Revisão (26/12/2026): quem é Chefe de Fase

- **Chefe de Fase é a tarefa de marco ou de dificuldade 4.** O código contava também `rtmRisk`, que só diz que a tarefa
  não tem vínculo com projeto nem com a jornada. Com isso, toda tarefa criada à mão virava chefe, com o portão trancado
  no primeiro foco. O caminho crítico, previsto no início da fase, não fica gravado na tarefa e continua de fora.
- **O brasão do mural lê essa regra na própria tarefa** (`isBossTask`), sem buscar as entidades RPG. Um teste confere se
  ela continua igual à do Backend (`classifyEntityKind`).
- A regra vale para tarefas novas. As que já tinham um chefe na arena ficam com ele até serem concluídas.
