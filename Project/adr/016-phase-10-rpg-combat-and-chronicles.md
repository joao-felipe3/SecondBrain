# ADR 016 — Fase 10: Narrativa, Motor RPG, Combate em Tempo Real e Crônicas

- **Status**: Aceito (2026-12-10)
- **Contexto**: A Fase 10 transforma o trabalho diário do SecondBrain em progressão RPG sem bloquear nenhuma tarefa real no Kanban/Mural e sem privilegiar projetos técnicos sobre projetos generalistas.

## Decisões

1. **Classes Metodológicas (Strategy) e Portas Limpas**:
   - `CharacterClass` (`adventurer`, `mage`, `rogue`, `guardian`) concentra parâmetros de combate, limiar de `FLOW_STATE` e modificadores de recompensa no pipeline de `activeModifiers`, evitando `if/else` espalhado.
   - `EnergyReaderService` lê energia discreta (0–100) com fallback neutro `60`, preparando a entrada biométrica da Fase 14.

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
