# ADR-018: Monitoramento Assistido, Privacidade, Regras Se-Então e EMA (Fase 11)

- **Status**: ✅ Aceito
- **Data**: 2026-12-13
- **Domínio**: Backend e Frontend

## 1. Contexto
A Fase 11 introduz monitoramento de contexto assistido por IA, intervenções gentis ("sem capataz"), regras "Se-Então" baseadas em eventos do app e check-in ultrarrápido EMA — sem depender do desktop/OS (o Guardião do OS entra apenas na Fase 13 como fonte opcional).

## 2. Decisão
1. **Privacidade e sanitização obrigatória antes de persistir ou chamar IA**:
   - `signal-sanitizer.util.ts` remove URLs, tokens/JWT, e-mails, caminhos locais e números longos antes de gravar `ContextSignal` (limite de 140 caracteres).
   - `MonitoringPrivacyRule` (`Allowlist/Denylist`) avalia `recordSignal` e `allowAi` antes de gravar ou consultar o Gemini.
2. **Ordem estrita de classificação com cota diária e aprendizado**:
   - 1º Regras locais (`forcedLabel` / `allowAi: false`) → 2º `PromptRegistry` (`monitoring.classify-signal`) com missão/projeto ativos e até 6 correções recentes (`user-corrected`), respeitando `monitoringAiMaxPerDay` → 3º Fallback heurístico determinístico local.
3. **Intervenções leves sem punição**:
   - `Task.postponeCount` é incrementado atomicamente quando o prazo de tarefa aberta avança de dia, emitindo `DomainEvents.TaskPostponed` (`task.postponed`).
   - `IfThenRulesService` e `InterventionEngineService` respeitam cooldown anti-spam, sugerem desbloqueio em 5 min (`usePomodoro().startSprint(taskId, 300)`) e **nunca** disparam `combo-breaker` automático no motor de combate.
4. **EMA (5–10s) e correlação determinística**:
   - `EmaService` grava check-ins (`ema_checkins`), sincroniza `energy` com `EnergyReaderService.recordManual` e dispara `low-checkin` quando energia/humor ≤ 2.
   - `ema-correlation.util.ts` calcula correlações determinísticas por faixa e turno, exigindo amostra mínima ≥ 5 registros antes de emitir conclusões.

## 3. Onde no código
- Backend: `Backend/src/monitoring/`, `Backend/src/tasks/schemas/task.schema.ts`, `Backend/src/shared/events/task.events.ts`, `Backend/src/ai/prompts/monitoring/classify-signal.prompts.ts`.
- Frontend: `Frontend/composables/useMonitoring.ts`, `Frontend/composables/usePomodoro.ts`, `Frontend/features/monitoring/components/`, `Frontend/features/day/components/DayDrawer.vue`.

## 4. Consequências
- **Positivas**: Custo zero de IA para domínios/apps em regras locais, privacidade garantida por sanitização, UI diegética integrada em `/day` (gaveta animada em 6 frames + pergaminho da Torre de Vigília) e zero punição no combate.
- **Trade-offs**: Correlações EMA exigem ao menos 5 amostras antes de exibir insights.

## 5. Validação
- Suítes unitárias e de integração com `MongoMemoryServer` (`monitoring-slice1..4.integration.spec.ts`, `signal-classifier.spec.ts`, `ema-correlation.spec.ts`) e testes Vitest (`monitoring-slice1..4.spec.ts`).

## 6. ADRs Relacionadas
- [ADR-011](011-domain-events-bus.md) · [ADR-014](014-prompt-registry-and-ai-guardrails.md) · [ADR-017](017-phase-10-rpg-combat-and-chronicles.md)
